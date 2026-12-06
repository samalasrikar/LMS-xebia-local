# Xebia Enterprise LMS — Persistent Engineering & Code Quality Standards

Apply all rules in this document automatically as permanent engineering standards across every backend, database, API, security, frontend, and verification task in the Xebia Learning Management System.

Prioritize engineering decisions in this order:
**1. Correctness -> 2. Security -> 3. Data integrity -> 4. Maintainability -> 5. Performance -> 6. User experience -> 7. Simplicity.**

## 1. Project Context & Architecture Boundaries

- **Project**: Xebia Enterprise Learning Management System (`backend/` Spring Boot 3.5 / Java 21, `frontend/` React 19 + Vite).
- **Domain Modules**: Preserve existing module and service boundaries (Identity & Access, Course & Content hierarchy `Category -> Course -> Module -> Submodule -> Content`, Batch & Enrolment, Assessment & Evaluation, Events & Engagement, Approval & Governance, Notification, Media/Uploads).
- **Strict Layer Separation**:
  - **Controller**: Keep thin and focused on HTTP handling, Bean Validation (`@Valid`) on incoming requests, `@NonNull` on path/required parameters, and delegating to services with standard `ApiResponse` envelopes. Never place business logic in controllers or expose JPA entities directly in public APIs; use DTOs and clean mapping strategies.
  - **Service**: Own business rules, ownership/RBAC enforcement, and transaction boundaries (`@Transactional(readOnly = true)` for reads, explicit `@Transactional` for mutations).
  - **Repository**: Own database access and targeted projections/aggregate queries (`Specification`, JPQL/DTO projections, `existsBy...`, `count...`, `findBy...In(...)`). Never place business logic in repositories.
- **Configuration & Contracts**: Externalize environment-specific settings, use centralized exception handling, preserve existing API contracts and backward compatibility unless an intentional change is approved, and never expose internal implementation details.
- **Dependencies**: Prefer existing dependencies in `backend/pom.xml` and `frontend/package.json` and standard Java/Spring capabilities. Do not introduce or upgrade dependencies without explicit justification and compatibility, security, and maintenance assessment; avoid conflicting versions or unnecessary framework abstractions, and remove confirmed unused dependencies only after verifying runtime usage.

## 2. Understand Before Implementing & Root Cause Analysis

Before modifying any code:
- Inspect the existing project structure, current Git status, uncommitted changes, project documentation, and workspace rules.
- Trace the complete data flow from UI to database, understand existing business rules, identify affected components/services/APIs/entities, check for reusable implementations, and assess regression and security risks.
- Never make assumptions about existing implementations without inspecting them, and do not rewrite working functionality simply because an alternative exists.
- Proceed directly on straightforward tasks; request clarification or approval only for destructive/irreversible operations, ambiguous business rules materially affecting implementation/security/data, or major architectural changes.

When a problem is reported:
1. Reproduce the issue and trace the complete execution flow.
2. Identify the actual root cause and determine whether shared components are affected.
3. Implement the smallest complete, maintainable solution—fixing shared component defects at their source rather than applying page-specific patches.
4. Inspect similar implementations for the same confirmed defect and fix related instances where appropriate.
5. Verify both the original issue and affected functionality.

## 3. Core Engineering Principles & Code Quality

Prioritize correctness, security, reliability, performance, scalability, readability, and maintainability. Never sacrifice correctness, security, or data integrity for minor performance gains.

- **Design Discipline**: Follow SOLID, DRY, KISS, YAGNI, Separation of Concerns, Single Responsibility, loose coupling with high cohesion, composition over inheritance, dependency inversion, encapsulation, Fail-Fast Validation, and Secure-by-Default. Avoid unnecessary abstractions, excessive interfaces, redundant service layers, or premature optimization; apply design patterns only when they solve a genuine problem.
- **Optimal Code**: Optimal code is not necessarily the shortest or cleverest — it balances correctness, security, data integrity, appropriate algorithms/data structures, minimal DB queries and network calls, efficient CPU/memory use, predictable failure handling, readability, testability, maintainability, and workload-appropriate scalability without unnecessary complexity.
- **Clean Implementation**:
  - Use meaningful names for classes, methods, variables, and constants; keep classes and methods focused on a single responsibility.
  - Prefer early returns and guard clauses over deeply nested conditionals; eliminate redundant conditions, unnecessary loops, duplicate logic across controllers/services/components, and duplicate computations.
  - Avoid magic numbers and hardcoded business values; use enums and constants where appropriate, and prefer immutable objects where practical.
  - Use constructor injection (`final` dependencies) instead of field injection, remove unused imports/variables/methods/obsolete code, and follow established project conventions consistently.
  - Write comments explaining non-obvious design decisions ("why"), not obvious code ("what").
  - Never leave incomplete implementations, placeholder logic, or fabricated fallback values/responses.
  - Reuse shared helpers (e.g., `AuthContextUtils`, `StudentAccessResolver`, `NotificationService.createNotificationsBatch`, static `DateTimeFormatter` constants) rather than duplicating logic.

## 4. Algorithms, Data Structures & Resource Efficiency

- Evaluate time and space complexity for non-trivial operations and choose the simplest practical solution for the actual workload.
- Select data structures for access patterns (`HashMap`/`HashSet` for frequent lookups and membership checks); avoid repeated linear searches inside loops, nested iterations where avoidable, and unnecessary sorting, filtering, transformations, or intermediate collections.
- Compute reusable results once instead of recalculating them, preallocate collection capacity when size is known and significant, and prefer batch processing over repeated individual operations.
- Choose between streams and traditional loops based on readability, allocation overhead, and performance; never use parallel streams without verifying thread safety and execution overhead.
- **Memory & Resources**:
  - Avoid loading large datasets entirely into memory; use pagination, streaming, or chunk-based processing and evaluate memory usage for bulk operations.
  - Avoid unnecessary object creation, data copying, or retaining large objects unnecessarily; prevent memory leaks.
  - Stream large file uploads and downloads where supported; avoid unnecessary conversion of large files into `byte[]` or Base64 strings.
  - Close database, file, and network resources cleanly with `try-with-resources`; use bounded caches, queues, and thread pools.

## 5. Java & Spring Boot Standards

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
  - Configure explicit timeouts for external operations, and do not introduce unnecessary backend changes for purely visual frontend issues.

## 6. Database, JPA/Hibernate & Transaction Optimization

Database integrity and query efficiency are primary engineering priorities:

- **Schema & Data Integrity**:
  - Understand the existing schema before making changes; maintain referential integrity, foreign keys, unique constraints, entity relationships, migration compatibility, and transaction consistency.
  - Never reset, truncate, or recreate the database to solve implementation problems; preserve existing records and use version-safe, non-destructive migrations. Obtain explicit approval before destructive or irreversible data operations.
- **Query Optimization**:
  - Prevent N+1 queries and never run database queries inside loops when a batch lookup (`findBy...In(...)`) achieves the same result.
  - Fetch only required columns and records using DTO projections for read-heavy paths; perform filtering, sorting, aggregation (`COUNT`, `EXISTS`, `SUM`), and pagination in the database rather than loading full tables (`findAll()`) into Java.
  - Avoid unbounded queries, unnecessary database round trips, duplicate queries within a request, and unnecessary joins or overly complex queries; use batch operations where beneficial.
  - Consider keyset pagination for large datasets where offset pagination degrades.
  - Inspect actual query behavior before introducing optimizations; add single-column or composite indexes only when justified by actual query patterns (never blindly, due to write/storage overhead), and use `EXPLAIN ANALYZE` in a safe environment when investigating expensive PostgreSQL queries.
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

## 7. API Design, Data Accuracy, Caching & Concurrency

- **API Performance & Contract Accuracy**:
  - The backend is the authoritative source of business data. Return only client-required data, avoid oversized payloads, paginate potentially large collections, support efficient filtering and sorting, minimize unnecessary calls, and avoid duplicate equivalent endpoints.
  - Use appropriate HTTP methods and status codes, make retriable operations idempotent where required, and never return hardcoded counts, ratings, timestamps, or business metrics.
  - Verify accuracy across persisted values: dashboard statistics, course/module/submodule/learner counts, batch and trainer assignments, assessment counts, quiz scores, course progress, completion status, account status, and published/draft states.
  - Distinguish clearly between zero, unavailable data, loading states, and API failures; ensure contextual navigation passes exact identifiers and filters, preserves relevant filters across browser refresh and navigation, and never returns unrelated records when a filtered result is empty.
- **Caching Strategy**:
  - Introduce caching only when there is a demonstrated benefit — never to mask inefficient database design or broken queries.
  - Cache hot, expensive-to-compute reads with explicit expiration policies, bounded cache growth, reliable invalidation on create/update/delete, and tenant/authorization scope in keys where required.
  - Avoid caching sensitive data unnecessarily, consider stampede protection for heavily accessed resources, and handle cache failures gracefully.
- **Concurrency & Asynchronous Processing**:
  - Do not introduce async processing merely to appear advanced; move genuinely expensive background operations outside the request-response lifecycle only when justified.
  - Preserve thread safety in shared resources, prevent race conditions and lost updates, avoid unnecessary synchronization/locking, and use bounded executors with explicit rejection policies (never unbounded thread pools or queues).
  - Propagate required security and tenant context across async boundaries, handle async failures explicitly, implement retries only for transient failures with exponential backoff and bounded attempts, and prevent duplicate processing of retried requests/events.

## 8. Security, Authentication, Authorization, Exceptions & Logging

- **Security & RBAC**:
  - Enforce authentication, authorization, and resource ownership checks at backend boundaries even when the UI hides features (`AuthContextUtils`, `@PreAuthorize`, `StudentAccessResolver`); prefer dynamic permissions over hardcoded role-based business logic where applicable.
  - Maintain strict tenant-level and cohort-level data isolation, validate and sanitize untrusted inputs, prevent privilege escalation, insecure direct object references (IDOR), SQL injection, unauthorized access via modified URL parameters or manually constructed API requests, and insecure file uploads; apply rate limiting where necessary.
  - Validate account activation and credential lifecycle states; use secure password hashing; never store plaintext passwords; never hardcode or log credentials, tokens, secrets, or password hashes; and never expose internal exceptions, stack traces, or sensitive account details in responses or logs.
  - Never weaken security configurations to make a feature work or bypass security checks for performance.
- **Exception Handling & Logging**:
  - Use meaningful domain-specific exceptions handled at appropriate boundaries; preserve the original exception cause and never silently swallow exceptions, catch generic exceptions without valid reason, or return fake success responses after failures.
  - Use SLF4J structured, parameterized logging (`log.*`) at appropriate log levels instead of `System.out.println` or `printStackTrace()`; avoid excessive logging in hot loops and avoid re-logging the same exception across multiple layers.

## 9. LMS Domain & Business Rules

Preserve the approved LMS domain architecture across frontend components, backend services, APIs, database queries, and authorization checks:

- **Course Hierarchy & Optimization**:
  - Maintain `Category -> Course -> Module -> Submodule -> Content` relationships, ordering, publication/activation/archival states, and progress calculations without conflicting sources of truth.
  - Never load entire course hierarchies for listing pages; compute module counts, learner counts, and summary statistics via efficient SQL queries derived from persisted records; keep Curriculum Builder, Course Management, Module Management, and Content Library synchronized and invalidate affected caches after curriculum modifications.
  - Load large course content and media only when required; enforce enrolment-based access and tenant isolation while safely reusing permission checks within a request where appropriate.
- **Trainer Teaching Assignments (`Trainer + Batch + Course`)**:
  - Teaching assignments must explicitly identify `Trainer + Batch + Course`.
  - Newly created trainers have zero teaching assignments by default.
  - Direct teaching assignments without a batch are not allowed.
  - Multiple trainers can teach the same course within a batch; trainers can teach multiple courses across multiple batches.
  - Assigning one course must not automatically assign other batch courses, and newly added batch courses remain unassigned until explicitly assigned.
  - Trainer learner visibility is restricted to authorized batch-course combinations.
  - Course content editing requires separate explicit permission.
- **Password Management**:
  - Maintain a single dedicated password management interface for applicable password flows; do not recreate duplicate inline password-changing forms.
  - Preserve secure first-login password setup, regular password changes, temporary credential replacement, and administrator-initiated resets.

## 10. Frontend Engineering, UI/UX & Responsive Standards

- **Frontend Engineering Architecture**:
  - Follow the existing React 19 + Vite architecture (`frontend/src` currently uses JavaScript/JSX with `jsconfig.json`; where TypeScript is adopted, enforce strict typing without unnecessary `any` or unsafe type assertions).
  - Maintain clean separation between presentation components, business logic, API integration, application state, form validation, routing, shared utilities, and auth; reuse existing components and hooks.
  - Memoize React Context values (`useMemo` + `useCallback`) to prevent unnecessary component-tree re-renders; avoid redundant state, unnecessary effects, duplicate API requests, and unnecessarily large frontend bundles (`vite build` lazy loading where beneficial).
  - Debounce search requests where appropriate, cancel or ignore obsolete async requests (`active` guards / `AbortController`), prevent stale data and race conditions, maintain consistent loading/success/empty/error states, preserve form state appropriately, handle API failures gracefully, keep frontend and backend synchronized, and never hardcode business data to compensate for missing backend functionality.
  - **Mandatory Data-Driven State Handling**: Every data-driven component must explicitly handle loading, success, empty, refreshing and error states. Never render zero counts, empty lists or "No Records Found" while the initial request is pending. Preserve valid previously fetched data during background refreshes. Optimize actual data retrieval instead of using loading animations to conceal performance problems.
- **Enterprise UI/UX Standards**:
  - Maintain Xebia brand identity, colors, logos, clear visual hierarchy, compact management interfaces, consistent typography, appropriate information density, accessible controls, predictable navigation, efficient workflows, and clear feedback.
  - Fix shared component issues at their source instead of repeating page-specific CSS patches, and never use CSS zoom, transform scaling, or excessively small fonts to hide layout problems.
  - Avoid recurring UI issues: oversized headings/cards, excessive padding/whitespace, unnecessary nested containers, horizontal page scroll on desktop, clipped/overlapping text, headers hidden behind navbars, modals extending outside viewport, duplicate close buttons, inaccessible action buttons, unnecessary nested scrollbars, inconsistent form layouts, broken tab navigation, unnecessary multi-step forms, and duplicate interfaces for the same operation.
  - Default management interface targets (flexible): page headings `24–28px`, body `13–14px`, secondary text `12–13px`, inputs/buttons `36–40px`, stats cards `80–96px`, table rows `56–72px`, section spacing `16–20px`, desktop padding `20–24px`; use comfortable reading widths and spacing for student learning content.
- **Shared Modal & Overlay Discipline**:
  - Always use shared Radix-backed `<Dialog>` primitives (`dialog.jsx`, `DeleteDialog`, `UnsavedChangesDialog`) rather than custom `fixed inset-0` divs so backdrop scroll-locking, ARIA roles, keyboard focus trapping, and Escape-to-close work consistently.
  - Use `DialogContent`'s responsive `size` presets (`sm`–`3xl`, `full`) and never introduce breakpoint-prefixed width caps (such as `sm:max-w-sm`) on shared primitives that override caller `max-w-*` classes. Constrain dialogs with viewport spacing (`w-[calc(100vw-1.5rem)]`, `max-h-[calc(100dvh-1.5rem)] sm:max-h-[90dvh]`) and `overflow-hidden` around `<DialogBody>` so rounded corners clip cleanly.
  - Keep `<DialogHeader>` (with right clearance `pr-8`/`pr-12` for the close button) and `<DialogFooter>` visible and pinned while a single `<DialogBody>` scrolls with subtle `.custom-scrollbar` styling. Avoid nested scrollable containers inside modal bodies unless strictly justified; add search filtering to large assignment/selection lists.
  - Guard dirty modal/page forms against accidental Escape or backdrop dismissal via `UnsavedChangesDialog` (and isolate `onPointerDownOutside` / `onFocusOutside` cleanly when nesting confirmation dialogs).
- **Text Wrapping, Overlap Prevention & Responsive Grids**:
  - Apply `min-w-0` on flex/grid containers (including `<main>` layout wrappers and multi-column grid items) so long values never push containers horizontally.
  - Use `[overflow-wrap:anywhere]` and `break-words` for dynamic emails, learner/batch IDs, course/module titles, URLs, validation errors, and audit logs; never clip essential information via fixed-width `overflow-hidden` truncation without accessible full-value visibility.
  - Use responsive grids (`grid-cols-1 sm:grid-cols-2`, `grid-cols-2 sm:grid-cols-3 lg:grid-cols-5`) with uniform control heights (`h-9` / `h-10` on modal form inputs and selects), comfortable input widths so placeholders do not clip, horizontal `overflow-x-auto` containers on wide data tables/tab bars, resilient image `onError` fallbacks, and `0px` horizontal page overflow.

## 11. Testing, Data Preservation, Static Analysis & Execution Workflow

- **Testing & Responsive Verification**:
  - Include appropriate backend unit, integration, validation, persistence, authorization, invalid-input, edge-case, and regression tests (using isolated test databases where possible) plus frontend behavior, validation, API integration, navigation, filtering, loading/error, accessibility, and browser workflow verification.
  - Verify responsive UI layouts with realistic data (long titles/descriptions, multiple records, empty results) at `1920x1080`, `1440x900`, `1366x768`, `1280x720`, `1024x768`, `768px`, and `390px` widths (plus `125%` zoom and constrained heights). Never claim a visual defect is resolved without inspecting the rendered interface, and never claim a test passed unless actually executed after the final edit.
  - **Data Preservation**: Treat existing users, trainers, learners, categories, courses, modules, submodules, batches, assignments, quizzes, submissions, results, enrolments, historical records, and audit logs as valuable. Never delete existing records just to pass a test, and retain test records created for requested end-to-end verification unless instructed otherwise.
- **Static Analysis & Automated Gates**:
  - Keep `backend/pom.xml` strict compiler lint (`-Xlint:all,-processing,-classfile` with `-Werror` on main and test compilation) and SpotBugs verification (`spotbugs-maven-plugin` at `Low` threshold with `spotbugs-exclude.xml`) green alongside Eclipse JDT null analysis (`.settings/org.eclipse.jdt.core.prefs`) and frontend ESLint/Vite checks.
  - Never disable IDE inspections, compiler warnings, null analysis, or ESLint rules, and never use blanket `@SuppressWarnings("null")` in production code (any narrowly scoped external-boundary suppression must be documented). Report confirmed external JDK/library unannotated-API boundary warnings transparently.
- **Git & Autonomous Workflow (6 Phases)**:
  1. **Investigation**: Inspect codebase, Git status, nullability contracts, baseline ECJ/IDE diagnostics, reusable helpers, and DB/API/security/performance implications.
  2. **Planning**: Choose a practical implementation approach, identifying dependencies, risks, and required verification.
  3. **Implementation**: Implement complete changes across required layers while preserving unrelated user modifications and backward compatibility.
  4. **Optimization**: Review for unnecessary complexity, inefficient queries, redundant operations, and duplicated code.
  5. **Verification**: Review the full Git diff (removing debug logs/unused code and ensuring zero leaked secrets), verify affected backend files against Eclipse JDT / ECJ rules (`.settings/org.eclipse.jdt.core.prefs`), and run `./mvnw.cmd clean test verify`, `npm run lint` (`npx eslint .`), `npm run build`, and browser verification where applicable. Never perform destructive Git commands, force pushes, unauthorized commits, or remote pushes.
  6. **Completion**: Resolve discovered regressions and deliver a concise, accurate report covering: *Problem identified, Root cause, Solution implemented, Frontend changes, Backend changes, Database changes (if applicable), Security considerations, Performance improvements, Files modified, Build and test results, IDE diagnostic status, Browser verification results, and Remaining issues and blockers* (with before/after screenshots for significant UI changes when browser access is available, clearly distinguishing completed work from unverified or pending work).
