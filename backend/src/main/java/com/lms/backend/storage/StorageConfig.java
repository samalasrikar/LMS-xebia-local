package com.lms.backend.storage;

import java.net.URI;
import java.time.Duration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.lang.NonNull;

import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.http.SdkHttpClient;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

/**
 * Configures local fallback storage and, when Cloudflare R2 credentials are supplied,
 * wires the S3-compatible R2 client and presigner with explicit timeouts and R2-required flags.
 */
@Configuration
@EnableConfigurationProperties(StorageProperties.class)
public class StorageConfig {

    private static final Logger log = LoggerFactory.getLogger(StorageConfig.class);
    private static final Region R2_AUTO_REGION = Region.of("auto");

    @Bean
    public LocalMediaStorageService localMediaStorageService(
            @Value("${app.upload.dir:uploads}") @NonNull String uploadDir,
            @NonNull MediaFileValidator fileValidator) {
        return new LocalMediaStorageService(uploadDir, fileValidator);
    }

    @Bean
    @Primary
    public MediaStorageService mediaStorageService(
            @NonNull StorageProperties properties,
            @NonNull MediaFileValidator fileValidator,
            @NonNull LocalMediaStorageService localMediaStorageService) {
        if (!properties.shouldUseR2()) {
            log.info("Media storage configured with local provider (R2 credentials not set or provider=local).");
            return localMediaStorageService;
        }

        StorageProperties.R2Properties r2 = properties.getR2();
        String endpoint = properties.resolveR2Endpoint();
        String accessKeyId = r2.getAccessKeyId();
        String secretAccessKey = r2.getSecretAccessKey();
        String bucket = r2.getBucket();
        if (endpoint == null || accessKeyId == null || secretAccessKey == null || bucket == null) {
            throw new IllegalStateException("Incomplete Cloudflare R2 configuration");
        }

        S3Client s3Client = buildS3Client(endpoint, accessKeyId, secretAccessKey, r2);
        S3Presigner s3Presigner = buildS3Presigner(endpoint, accessKeyId, secretAccessKey);

        log.info("Media storage configured with Cloudflare R2 bucket '{}' (directUploadEnabled={}).",
                bucket.trim(), r2.isDirectUploadEnabled());
        return new R2MediaStorageService(
                s3Client,
                s3Presigner,
                properties,
                fileValidator,
                localMediaStorageService);
    }

    // AWS SDK builders return unannotated types under Eclipse JDT null analysis.
    @SuppressWarnings("null")
    @NonNull
    private static S3Client buildS3Client(
            @NonNull String endpoint,
            @NonNull String accessKeyId,
            @NonNull String secretAccessKey,
            @NonNull StorageProperties.R2Properties r2) {
        URI endpointUri = URI.create(endpoint);
        StaticCredentialsProvider credentialsProvider = StaticCredentialsProvider.create(
                AwsBasicCredentials.create(accessKeyId.trim(), secretAccessKey.trim()));

        // R2 requires path-style access and chunkedEncodingEnabled=false for PutObject SigV4 signatures.
        S3Configuration s3Config = S3Configuration.builder()
                .pathStyleAccessEnabled(true)
                .chunkedEncodingEnabled(false)
                .build();

        SdkHttpClient httpClient = UrlConnectionHttpClient.builder()
                .connectionTimeout(Duration.ofSeconds(r2.getConnectTimeoutSeconds()))
                .socketTimeout(Duration.ofSeconds(r2.getSocketTimeoutSeconds()))
                .build();

        return S3Client.builder()
                .httpClient(httpClient)
                .endpointOverride(endpointUri)
                .credentialsProvider(credentialsProvider)
                .region(R2_AUTO_REGION)
                .serviceConfiguration(s3Config)
                .overrideConfiguration(cfg -> cfg
                        .apiCallTimeout(Duration.ofSeconds(r2.getSocketTimeoutSeconds() + 30L))
                        .apiCallAttemptTimeout(Duration.ofSeconds(r2.getSocketTimeoutSeconds())))
                .build();
    }

    // AWS SDK builders return unannotated types under Eclipse JDT null analysis.
    @SuppressWarnings("null")
    @NonNull
    private static S3Presigner buildS3Presigner(
            @NonNull String endpoint,
            @NonNull String accessKeyId,
            @NonNull String secretAccessKey) {
        URI endpointUri = URI.create(endpoint);
        StaticCredentialsProvider credentialsProvider = StaticCredentialsProvider.create(
                AwsBasicCredentials.create(accessKeyId.trim(), secretAccessKey.trim()));
        return S3Presigner.builder()
                .endpointOverride(endpointUri)
                .credentialsProvider(credentialsProvider)
                .region(R2_AUTO_REGION)
                .serviceConfiguration(S3Configuration.builder()
                        .pathStyleAccessEnabled(true)
                        .build())
                .build();
    }
}
