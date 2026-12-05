# Xebia Enterprise LMS — Persistent Engineering & Code Quality Rules

Apply all backend rules in this document automatically to every backend task without requiring repetition, alongside the established project and frontend standards below.

## 1. Project Context & Architecture Boundaries

- **Project**: Xebia Enterprise Learning Management System (`backend/` Spring Boot 3.5 / Java 21, `frontend/` React 19 + Vite).
- **Domain Modules**: Preserve existing module and service boundaries (Identity & Access, Course & Content hierarchy `Category -> Course -> Module -> Submodule -> Content`, Batch & Enrolment, Assessment & Evaluation, Events & Engagement, Approval & Governance, Notification, Media/Uploads).
- **Strict Layer Separation**:
  - **Controller**: Keep thin and focused on HTTP handling, Bean Validation (`@Valid`) on incoming requests, `@NonNull` on path/required parameters, and delegating to services with standard `ApiResponse` envelopes. Never place business logic in controllers or expose JPA entities directly in public APIs; use DTOs and clean mapping strategies.
  - **Service**: Own business rules, ownership/RBAC enforcement, and transaction boundaries (`@Transactional(readOnly = true)` for reads, explicit `@Transactional` for mutations).
  - **Repository**: Own database access and targeted projections/aggregate queries (`Specification`, JPQL/DTO projections, `existsBy...`, `count...`, `findBy...In(...)`). Never place business logic in repositories.
- **Configuration & Contracts**: Externalize environment-specific settings, use centralized exception handling, preserve existing API contracts and backward compatibility unless an intentional change is approved, and never expose internal implementation details.
- **Dependencies**: Prefer existing dependencies in `backend/pom.xml` and `frontend/package.json` and standard Java/Spring capabilities. Do not introduce or upgrade dependencies without explicit justification and compatibility, security, and maintenance assessment; avoid conflicting versions or unnecessary framework abstractions, and remove confirmed unused dependencies only after verifying runtime usage.

## 2. Core Engineering Principles & Code Quality

Prioritize correctness, security, reliability, performance, scalability, readability, and maintainability. Never sacrifice correctness, security, or data integrity for minor performance gains.

- **Design Discipline**: Follow SOLID, DRY, KISS, YAGNI, Separation of Concerns, loose coupling with high cohesion, composition over inheritance, Fail-Fast Validation, and Secure-by-Default. Do not overengineer simple requirements or introduce premature optimization; apply design patterns only when they solve a genuine problem.
- **Optimal Code**: Optimal code is not necessarily the shortest or cleverest — it balances correctness, security, data integrity, appropriate algorithms/data structures, minimal DB queries and network calls, efficient CPU/memory use, predictable failure handling, readability, testability, maintainability, and workload-appropriate scalability without unnecessary complexity.
- **Clean Implementation**:
  - Use meaningful names for classes, methods, variables, and constants; keep classes and methods focused on a single responsibility.
  - Prefer early returns and guard clauses over deeply nested conditionals; eliminate redundant conditions, unnecessary loops, duplicate logic, and duplicate computations.
  - Avoid magic numbers and hardcoded business values; use enums and constants where appropriate, and prefer immutable objects where practical.
  - Use constructor injection (`final` dependencies) instead of field injection, remove unused imports/variables/methods/obsolete code, and follow established project conventions consistently.
  - Write comments explaining non-obvious design decisions ("why"), not obvious code ("what").
  - Never leave incomplete implementations, placeholder logic, or fabricated fallback values/responses.
  - Reuse shared helpers (e.g., `AuthContextUtils`, `StudentAccessResolver`, `NotificationService.createNotificationsBatch`, static `DateTimeFormatter` constants) rather than duplicating logic.
  - **Frontend React Conventions**: Memoize React Context values (`useMemo` + `useCallback`) to prevent unnecessary component-tree re-renders.

## 3. Algorithms, Data Structures & Resource Efficiency

- Evaluate time and space complexity for non-trivial operations and choose the simplest practical solution for the actual workload.
- Select data structures for access patterns (`HashMap`/`HashSet` for frequent lookups and membership checks); avoid repeated linear searches inside loops, nested iterations where avoidable, and unnecessary sorting, filtering, transformations, or intermediate collections.
- Compute reusable results once instead of recalculating them, preallocate collection capacity when size is known and significant, and prefer batch processing over repeated individual operations.
- Choose between streams and traditional loops based on readability, allocation overhead, and performance; never use parallel streams without verifying thread safety and execution overhead.
- **Memory & Resources**:
  - Avoid loading large datasets entirely into memory; use pagination, streaming, or chunk-based processing and evaluate memory usage for bulk operations.
  - Avoid unnecessary object creation, data copying, or retaining large objects unnecessarily; prevent memory leaks.
  - Stream large file uploads and downloads where supported; avoid unnecessary conversion of large files into `byte[]` or Base64 strings.
  - Close database, file, and network resources cleanly with `try-with-resources`; use bounded caches, queues, and thread pools.

## 4. Java & Spring Boot Standards

- **Consistent Nullability Standard (`org.springframework.lang` + `lombok.config`)**:
  - **Annotations & Tooling**: Standardize on Spring's `@NonNull`, `@Nullable`, and `@NonNullApi` (`org.springframework.lang`) matching `.settings/org.eclipse.jdt.core.prefs`, with `backend/lombok.config` (`lombok.addNullAnnotations = SPRING`) so Lombok-generated accessors, constructors, equals/hashCode, and builders inherit field nullability without extra dependencies.
  - **Method Parameters & Return Values**: Declare `@NonNull` / `@Nullable` accurately at service, controller, security, and utility boundaries so upstream helpers (`requireNonBlankId`, `sanitizeCourseIds`, `normalizeIndianMobile`, lookup loaders) carry guarantees to downstream callers instead of pushing defensive checks down to every call site.
  - **Package-Level `@NonNullApi`**: Apply `@NonNullApi` only to pure immutable DTO, response, or stateless utility packages (such as `com.lms.backend.common.response`). Do not apply `@NonNullApi` to mixed packages containing mutable `@Entity` classes or Jackson `@Data`/`@NoArgsConstructor` request POJOs whose fields start `null`.
  - **DTO Fields & Records**: Mark optional record components/fields `@Nullable` and required ones `@NonNull`. Validate required record invariants in compact constructors where appropriate, and provide static comparator methods on DTO records (e.g., `CoTrainerSummary::compareByName`) when sorting via streams or lists.
  - **Entity Fields & Generated Getters/Setters**: Annotate genuinely nullable persistence/profile fields with `@Nullable`; do not blindly mark every JPA field `@NonNull` (generated IDs and optional metadata begin `null`). With `lombok.addNullAnnotations = SPRING`, generated getters/setters preserve field nullability automatically.
  - **Repository Methods**: Annotate `@NonNull` on guaranteed container returns (`List`, `Page`, `Optional`), `@Nullable` on optional filter parameters and nullable SQL scalar aggregates (`AVG`, `MAX`, `MIN`), and consistent input parameter contracts for Spring Data methods.
  - **Service Methods, Optionals & Local Narrowing**: Never return `null` from an `Optional` or `Collection` method (return `Optional.empty()` or an empty mutable collection). Extract nullable entity getters or `Optional.orElse(null)` results into local variables for Eclipse JDT flow-sensitive narrowing instead of calling getters repeatedly or dereferencing unannotated JDK `Optional.orElseThrow()`.
  - **Collections & Generic Types**: Distinguish nullable caller inputs (`@Nullable Collection<Long>`) from non-null returned collections (`@NonNull Set<Long>`). When returning typed `@NonNull` collections under Eclipse JDT without external JDK `.eea` files, prefer typed constructors (`new LinkedHashSet<>()`, `new ArrayList<>()`, `new HashMap<>()`) over unannotated JDK `Set.of()`/`List.of()` where JDT flags generic `@NonNull` conversions, and keep elements consistent with `@NonNull`.
  - **Method References**: Avoid unbound instance method references (`Entity::getField`, `Double::doubleValue`, `AbstractHttpConfigurer::disable`) when passed to unannotated JDK `Stream<T>`, `Optional<T>`, or `Customizer<T>` descriptors that trigger Eclipse JDT `Java(67109822)`; resolve the contract cleanly via DTO static comparator references, explicit local narrowing in loops, or typed helpers rather than empty lambda churn.
  - **Prohibited Workarounds**: Prefer compile-time safety over runtime workarounds and avoid raw generic types or unsafe casts. Never disable Eclipse JDT null analysis or IDE inspections, downgrade warning severities, add blanket `@SuppressWarnings("null")` in production code, insert unnecessary `Objects.requireNonNull(...)` solely to silence warnings, add meaningless null checks on already `@NonNull` values, or return fabricated fallback values.
- **Java Idioms**:
  - Use `Optional` appropriately for potentially absent return values; never return `null` from an `Optional`-returning method and avoid unnecessary wrapping/unwrapping.
  - Use Java `record`s for immutable DTOs where supported and appropriate, `StringBuilder` for significant repeated string concatenation, `BigDecimal` for exact decimal precision, and the `java.time` API for date/time handling.
  - Avoid deprecated APIs when supported replacements exist, and use `@ExtendWith(MockitoExtension.class)` rather than unclosed `MockitoAnnotations.openMocks(this)` in tests.
- **Spring Boot Specifics**:
  - Avoid circular dependencies, unnecessary Spring beans/application contexts, and shared mutable state in singleton components.
  - Understand Spring proxy behavior (such as self-invocation bypass) before applying `@Transactional`, caching, or `@Async`.
  - Configure explicit timeouts for external operations.

## 5. Database, JPA/Hibernate & Transaction Optimization

Database efficiency is a primary optimization priority:

- **Query Optimization**:
  - Eliminate N+1 queries and never run database queries inside loops when a batch lookup (`findBy...In(...)`) achieves the same result.
  - Fetch only required columns and records using DTO projections for read-heavy paths; perform filtering, sorting, aggregation (`COUNT`, `EXISTS`, `SUM`), and pagination in the database rather than loading tables (`findAll()`) into Java.
  - Use batch inserts/updates for bulk operations, avoid unnecessary round trips or repeated queries for the same data within one request, and avoid unnecessary joins or overly complex queries.
  - Consider keyset pagination for large datasets where offset pagination degrades.
  - Maintain primary keys, foreign keys, and unique constraints; add single-column or composite indexes based on actual query patterns (never blindly, due to write/storage overhead), and use `EXPLAIN ANALYZE` in a safe environment when investigating expensive PostgreSQL queries.
- **JPA & Hibernate**:
  - Prefer lazy loading unless eager loading is explicitly justified; fetch needed associations via fetch joins, entity graphs, or projections rather than loading full entity graphs for simple responses.
  - Avoid `findAll()` on entities with `@ElementCollection` or `EAGER` associations when only IDs, counts, or existence checks are needed, and avoid pagination over collection fetch joins (which forces in-memory pagination).
  - Never rely on Open Session in View (`open-in-view`) to mask poor fetching strategies.
  - Use appropriate cascades and prevent unintended cascading deletes; avoid Lombok `@Data` on entities with complex relationships and exclude lazy relationships from `equals`, `hashCode`, and `toString`.
  - Use Hibernate dirty checking appropriately (avoid redundant `save()` on managed entities), use batch fetching/writes where beneficial, and use optimistic locking (`@Version`) where concurrent updates risk lost changes.
- **Transaction Management**:
  - Scope transactions around complete business operations and keep them as short as reasonably possible (`@Transactional(readOnly = true)` for reads; `@Transactional` for mutations).
  - Avoid unnecessary nested transactions and never execute slow external network calls inside database transactions.
  - Ensure failures roll back incomplete operations, understand propagation and isolation levels before changing them, protect concurrent data integrity, and rely on database constraints as final protection against invalid or duplicate records.

## 6. API Design, Caching & Concurrency

- **API Performance & Correctness**:
  - Return only client-required data, avoid oversized payloads, paginate potentially large collections, support efficient filtering and sorting, minimize unnecessary calls, and avoid duplicate equivalent endpoints.
  - Use appropriate HTTP methods and status codes, make retriable operations idempotent where required, and never return hardcoded counts, ratings, timestamps, or business metrics (responses must reflect the actual source of truth).
- **Caching Strategy**:
  - Introduce caching only when there is a demonstrated benefit — never to mask inefficient database design.
  - Cache hot, expensive-to-compute reads with explicit expiration policies, bounded cache growth, reliable invalidation on create/update/delete, and tenant/authorization scope in keys where required.
  - Avoid caching sensitive data unnecessarily, consider stampede protection for heavily accessed resources, and handle cache failures gracefully.
- **Concurrency & Asynchronous Processing**:
  - Do not introduce async processing merely to appear advanced; move genuinely expensive background operations outside the request-response lifecycle only when justified.
  - Preserve thread safety in shared resources, prevent race conditions and lost updates, avoid unnecessary synchronization/locking, and use bounded executors with explicit rejection policies (never unbounded thread pools or queues).
  - Propagate required security and tenant context across async boundaries, handle async failures explicitly, implement retries only for transient failures with exponential backoff and bounded attempts, and prevent duplicate processing of retried requests/events.

## 7. Security, Data Integrity, Exceptions & Logging

- **Security**:
  - Enforce authentication, authorization, and resource ownership checks at backend boundaries even when the UI hides features (`AuthContextUtils`, `@PreAuthorize`, `StudentAccessResolver`); prefer dynamic permissions over hardcoded role-based business logic where applicable.
  - Maintain strict tenant-level data isolation, validate and sanitize untrusted inputs, prevent SQL injection, unauthorized resource access, and insecure file uploads, and apply rate limiting where necessary.
  - Never bypass security checks for performance, never hardcode or log credentials/tokens/secrets/confidential data, and never expose internal exceptions, stack traces, or sensitive details in responses or logs.
  - Use version-safe, non-destructive database operations; never execute destructive schema changes against production databases.
- **Exception Handling & Logging**:
  - Use meaningful domain-specific exceptions handled at appropriate boundaries; preserve the original exception cause and never silently swallow exceptions, catch generic exceptions without valid reason, or return fake success responses after failures.
  - Use SLF4J structured, parameterized logging (`log.*`) at appropriate log levels instead of `System.out.println` or `printStackTrace()`; avoid excessive logging in hot loops and avoid re-logging the same exception across multiple layers.

## 8. LMS-Specific Optimization Rules

- Retrieve course, module, submodule, and content data efficiently; never load entire course hierarchies for listing pages.
- Calculate module counts, learner counts, and summary statistics via efficient SQL queries derived from persisted records; never fabricate ratings, learner counts, or business metrics.
- Keep data consistent across Course Management, Module Management, Curriculum Builder, and Content Library, and invalidate affected caches after curriculum modifications.
- Load large course content and media only when required; preserve accurate course publishing, activation, and archival states.
- Enforce enrolment-based access and tenant isolation while safely reusing permission checks within the same request where appropriate.

## 9. IDE Diagnostics, Implementation Workflow & Definition of Done

- **Static Analysis & Automated Gates**: Keep `backend/pom.xml` strict compiler lint (`-Xlint:all,-processing,-classfile` with `-Werror` on both main and test compilation) and SpotBugs verification (`spotbugs-maven-plugin` at `Low` threshold with `spotbugs-exclude.xml`) green alongside Eclipse JDT null analysis (`.settings/org.eclipse.jdt.core.prefs`). Check all affected files for compilation errors, null type-safety violations, potential NPEs, redundant null checks, unchecked type conversions, deprecated APIs, unused imports/variables, resource leaks, concurrency issues, security vulnerabilities, and ESLint issues. Never disable IDE inspections, compiler warnings, null analysis, or ESLint rules, and never use blanket `@SuppressWarnings("null")` in production code (any narrowly scoped external-boundary suppression must be documented). Report confirmed external JDK/library unannotated-API boundary warnings transparently.
- **Mandatory Before / While / After Workflow**:
  1. **Before modifying code**: Understand the requirement, inspect existing nullability annotations on callers, callees, entities, DTOs, and repositories, note baseline IDE/ECJ diagnostics on the target files, identify reusable helpers, and evaluate DB/API/security/performance implications.
  2. **While modifying code**: Preserve architecture boundaries, keep `@NonNull`/`@Nullable` contracts accurate at their source (upstream helpers, repositories, DTO records), use local-variable narrowing and clean static comparators, avoid duplication and prohibited workarounds, and handle edge cases and failures explicitly.
  3. **After modifying code (Verification & Definition of Done)**:
     - Review modified code and the final Git diff for correctness, performance, null/type safety, zero redundant checks/unused imports, security, tenant isolation, readability, and maintainability.
     - Verify affected backend files against Eclipse JDT / ECJ rules (`.settings/org.eclipse.jdt.core.prefs`) and confirm zero newly introduced actionable errors or warnings, verifying any remaining messages trace only to unannotated third-party/JDK boundaries.
     - Run relevant backend and frontend builds, tests, and static checks (`./mvnw.cmd clean test verify` — covering `-Xlint` + `-Werror`, JUnit/integration tests, and `spotbugs:check` — plus `npm run build` and `npx eslint .` for frontend work), reporting exact verified counts, before/after diagnostic deltas, scope, known limitations, and unresolved diagnostics transparently. Never claim code is optimized, warning-free, or production-ready without post-edit verification.
     - Keep changes focused on the task; preserve unrelated user changes and never commit, push, or reset destructively unless explicitly requested.

## 10. Permanent Frontend UI/UX & Responsive Standards

- **Shared Modal & Overlay Discipline**:
  - Always use shared Radix-backed `<Dialog>` primitives (`dialog.jsx`, `DeleteDialog`, `UnsavedChangesDialog`) rather than custom `fixed inset-0` divs so backdrop scroll-locking, ARIA roles, keyboard focus trapping, and Escape-to-close work consistently.
  - Use `DialogContent`'s responsive `size` presets (`sm`–`3xl`, `full`) and never introduce breakpoint-prefixed width caps (such as `sm:max-w-sm`) on shared primitives that override caller `max-w-*` classes. Constrain dialogs with viewport spacing (`w-[calc(100vw-1.5rem)]`, `max-h-[calc(100dvh-1.5rem)] sm:max-h-[90dvh]`) and `overflow-hidden` around `<DialogBody>` so rounded corners clip cleanly.
  - Keep `<DialogHeader>` (with right clearance `pr-8`/`pr-12` for the close button) and `<DialogFooter>` visible and pinned while a single `<DialogBody>` scrolls with subtle `.custom-scrollbar` styling. Avoid nested scrollable containers inside modal bodies unless strictly justified; add search filtering to large assignment/selection lists.
  - Guard dirty modal/page forms against accidental Escape or backdrop dismissal via `UnsavedChangesDialog` (and isolate `onPointerDownOutside` / `onFocusOutside` cleanly when nesting confirmation dialogs).
- **Text Wrapping, Overlap Prevention & Grids**:
  - Apply `min-w-0` on flex/grid containers (including `<main>` layout wrappers and multi-column grid items) so long values never push containers horizontally.
  - Use `[overflow-wrap:anywhere]` and `break-words` for dynamic emails, learner/batch IDs, course/module titles, URLs, validation errors, and audit logs; never clip essential information via fixed-width `overflow-hidden` truncation without accessible full-value visibility.
  - Use responsive grids (`grid-cols-1 sm:grid-cols-2`, `grid-cols-2 sm:grid-cols-3 lg:grid-cols-5`) with uniform control heights (`h-9` / `h-10` on modal form inputs and selects), comfortable input widths so placeholders do not clip, horizontal `overflow-x-auto` containers on wide data tables/tab bars, resilient image `onError` fallbacks, and clean visual verification across desktop (`1920`, `1440`, `1280`), tablet (`1024`, `768`), mobile (`390`), constrained heights, and `125%` zoom with `0px` horizontal page overflow.
