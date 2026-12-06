# Xebia Enterprise LMS

An enterprise Learning Management System (LMS) built with **Spring Boot 3.5 (Java 21)** and **React 19 + Vite**, supporting multi-role workflows across **Admin**, **Trainer**, and **Student** portals with strict tenant/cohort authorization, Cloudflare R2 media storage, and optimized data loading.

---

## Core Portals & Capabilities

### Admin Portal
- **Executive Dashboard & Analytics**: Live KPIs, enrollment trends, top categories, recent courses, and notifications.
- **Curriculum Hierarchy**: End-to-end `Category -> Course -> Module -> SubModule -> Content` management, Curriculum Builder (text, code, tables, images, videos, PDFs), Content Library, and optimistic version-conflict protection (`CurriculumAccessGuard`).
- **People & Governance**:
  - **Learners Directory**: Onboarding, batch & direct course enrolments, first-login password setup tracking, temporary password resets with audit logs, account activation/deactivation, and safe deletion.
  - **Trainers Directory**: Independent trainer onboarding, explicit `(Trainer, Batch, Course)` teaching assignments, conflict detection/resolution, and explicit administrator-controlled course content-editing permissions.
  - **Batch & Event Management**: Cohort scheduling, trainer-course mapping, event creation with banners/timelines, and learner registration management.

### Trainer Portal
- **Trainer Workspace**: Scoped overview of assigned batches, live assignments, pending evaluations, and quiz metrics.
- **Assigned Courses & Curriculum Editing**: Read-only course access by default; authorized trainers with content-editing permission can manage curriculum in the shared Curriculum Builder with shared-batch warnings.
- **Assessments & Gradebook**: Quiz creation, Excel bulk import (`xlsx`), assignment creation (entire course / batches / individuals), and submission review with score evaluation, structured rejection reasons, notifications, and resubmission support.

### Student Portal
- **Learning Dashboard & Course Player**: Enrolled course cards, resume-learning tracking, interactive lesson progress (`StudentLessonDetail`), and resource downloads.
- **Assessments, Quizzes & Assignments**: Unified assessment view, timed quiz player & instant results, assignment submission/resubmission workflows, rejection feedback inspection, academic grades, certificates, and event registrations.

---

## Architecture & Performance Standards

- **Strict Backend Layering & Authorization**: Controllers enforce Bean Validation and delegates; services own `@Transactional` boundaries, ownership/cohort isolation (`AuthContextUtils`, `EnrolmentService`, `StudentAccessResolver`), and `@NonNull`/`@Nullable` contracts (`org.springframework.lang` + Eclipse JDT null analysis).
- **Optimized Queries & Storage**:
  - Lazy associations (`FetchType.LAZY` + `@BatchSize`), targeted SQL aggregations (`COUNT`/`SUM`/DTO projections), indexed tables, HikariCP/Hibernate batching, and request-scoped memoization.
  - Pluggable object storage via AWS SDK v2 (`s3` + `url-connection-client`) supporting Cloudflare R2 (`app.storage.provider`) alongside local fallback storage.
- **Scoped Frontend State & Loading UX**:
  - User/role/permission-isolated `@tanstack/react-query` caching (`frontend/src/shared/lib/queryClient.js`, `usePortalQueries.js`) with cross-tab sync, automatic cache clear on logout/account switch, and sidebar hover prefetching.
  - Layout-matched skeleton loaders, non-destructive background refresh indicators (`RefreshingPill`), and retryable error panels (`QueryErrorState`) that prevent temporary zero metrics or premature empty states.

---

## Technology Stack

### Backend (`backend/`)
- **Framework**: Spring Boot `3.5.15`, Java `21`
- **Persistence**: PostgreSQL (`org.postgresql:postgresql`), Spring Data JPA / Hibernate (`h2` for tests; `mysql-connector-j` included)
- **Security**: Spring Security + JJWT (`0.12.6`)
- **Storage**: AWS SDK for Java v2 S3 (`2.60.0`) with Cloudflare R2 integration
- **API & Quality**: SpringDoc OpenAPI / Swagger UI (`2.8.9`), Bean Validation, Lombok, SpotBugs (`4.10.5.0`)

### Frontend (`frontend/`)
- **Framework**: React `19`, Vite `8`
- **Routing & Data**: React Router DOM `7`, TanStack React Query `5`, TanStack React Table `8`, Axios
- **UI & Charts**: Tailwind CSS `4`, Radix UI / Base UI primitives, Lucide React, Recharts, Sonner, SheetJS (`xlsx`)

---

## Repository Structure

```text
LMS-xebia-local/
├── backend/
│   ├── pom.xml
│   ├── mvnw / mvnw.cmd
│   ├── .settings/org.eclipse.jdt.core.prefs
│   └── src/
│       ├── main/java/com/lms/backend/
│       │   ├── assessment/    assignment/    batch/        common/
│       │   ├── config/        controller/    enrolment/    event/
│       │   ├── exception/     learning/      notification/ progress/
│       │   ├── quiz/          role/          security/     service/
│       │   ├── storage/       student/       submission/   trainer/
│       └── test/java/com/lms/backend/
│
└── frontend/
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── app/layouts/       # Admin, Trainer & Student layouts, topbars, sidebars
        ├── features/          # admin, analytics, assessments, auth, batches, categories,
        │                      # content-library, courses, events, landing, student, trainer
        └── shared/            # queryClient, usePortalQueries, UI primitives, dataSync utilities
```

---

## Configuration

`backend/src/main/resources/application.properties` is intentionally gitignored so environment secrets are not committed. Configure the following properties in your local `application.properties` (or via environment variables) before running the backend:

- **Database & JPA**: `spring.datasource.url`, `spring.datasource.username`, `spring.datasource.password`, `spring.datasource.driver-class-name`, `spring.jpa.hibernate.ddl-auto`, `spring.jpa.open-in-view`, `spring.jpa.show-sql`
- **Security**: `app.jwt.secret`, `app.jwt.expiration-ms`
- **Media & Object Storage (Cloudflare R2 / Local)**: `app.storage.provider`, `app.storage.r2.account-id`, `app.storage.r2.endpoint`, `app.storage.r2.bucket`, `app.storage.r2.access-key-id`, `app.storage.r2.secret-access-key`, `app.storage.r2.key-prefix`, `app.storage.r2.presign-ttl-seconds`, `app.storage.r2.direct-upload-enabled`, `app.storage.max-file-bytes`, `app.storage.max-image-bytes`, `app.upload.dir`
- **Server**: `server.port` (defaults to `8080`)

---

## Setup & Verification

### 1. Backend (`http://localhost:8080`)
```powershell
cd backend
.\mvnw.cmd clean verify    # Compiles Java 21, runs 57 JUnit/integration tests & SpotBugs check
.\mvnw.cmd spring-boot:run
```
On macOS/Linux use `./mvnw clean verify` and `./mvnw spring-boot:run`.

OpenAPI/Swagger UI (when enabled): `http://localhost:8080/swagger-ui.html`

### 2. Frontend (`http://localhost:5173`)
```powershell
cd frontend
npm install
npm run lint
npm run build
npm run dev
```
