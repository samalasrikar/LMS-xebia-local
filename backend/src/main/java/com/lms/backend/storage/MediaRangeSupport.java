package com.lms.backend.storage;

import java.util.List;
import java.util.Optional;

import org.springframework.http.HttpRange;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;

import com.lms.backend.exception.BadRequestException;

/**
 * Shared HTTP Byte-Range resolution helper used consistently by local and R2 storage backends.
 */
final class MediaRangeSupport {

    private MediaRangeSupport() {
    }

    record ResolvedByteRange(
            long start,
            long end,
            long length,
            @NonNull String contentRangeHeader) {
    }

    static Optional<ResolvedByteRange> resolve(@Nullable String rangeHeader, long totalLength) {
        if (rangeHeader == null || rangeHeader.isBlank() || totalLength <= 0L) {
            return Optional.empty();
        }
        List<HttpRange> ranges;
        try {
            ranges = HttpRange.parseRanges(rangeHeader);
        } catch (IllegalArgumentException ex) {
            throw new BadRequestException("Invalid Range header");
        }
        if (ranges.isEmpty()) {
            return Optional.empty();
        }

        HttpRange firstRange = ranges.get(0);
        long start = firstRange.getRangeStart(totalLength);
        long end = Math.min(firstRange.getRangeEnd(totalLength), totalLength - 1L);
        if (start < 0L || start >= totalLength || end < start) {
            throw new BadRequestException("Requested byte range is out of bounds");
        }

        long length = end - start + 1L;
        String contentRange = "bytes " + start + "-" + end + "/" + totalLength;
        return Optional.of(new ResolvedByteRange(start, end, length, contentRange));
    }
}
