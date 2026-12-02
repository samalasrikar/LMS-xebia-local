# Xebia Enterprise LMS — Persistent Engineering & Code Quality Rules

## 1. Project Context & Architecture Boundaries

- **Project**: Xebia Enterprise Learning Management System (`backend/` Spring Boot 3.5 / Java 21, `frontend/` React 19 + Vite).
- Preserve existing module/service boundaries (Identity & Access, Course & Content hierarchy `Category -> Course -> Module -> Submodule -> Content`, Batch & Enrolment, Assessment & Evaluation, Events & Engagement, Approval & Governance, Notification, Media/Uploads).
- Maintain strict backend layer separation:
  - **Controller**: HTTP handling, input validation, `@NonNull` path/required parameters, delegating to services with standard `ApiResponse` envelopes. Never place business logic in controllers.
  - **Service**: Business rules, ownership/RBAC enforcement, and `@Transactional` boundaries (`@Transactional(readOnly = true)` for reads, explicit `@Transactional` for mutations).
  - **Repository**: Database access and targeted projections/aggregate queries (`Specification`, JPQL projections, `existsBy...`, `count...`, `findBy...In(...)`). Never place business logic in repositories.
- Use technology versions already configured in `backend/pom.xml` and `frontend/package.json`; do not introduce or upgrade dependencies without explicit justification.
- Preserve existing API contracts and backward compatibility unless an intentional change is approved.

## 2. Mandatory Code Quality Standards

For every future implementation, modification, or bug fix:

- Follow SOLID, DRY, KISS, YAGNI, Separation of Concerns, Fail-Fast Validation, and Secure-by-Default principles.
- Write efficient, production-ready code with appropriate time and space complexity; choose the simplest efficient algorithm and suitable data structures (e.g., `Map`/`Set` lookups instead of nested loops).
- Optimal code does not mean the shortest code — it means the best practical balance between correctness, performance, security, readability, and maintainability.
- Avoid premature optimization, unnecessary abstractions, duplicate logic, and overengineering.
- Minimize database queries, network requests, memory allocation, and unnecessary computation:
  - Prevent N+1 query problems; batch lookups (`findBy...In`) and aggregate/count in SQL rather than scanning `findAll()` in Java.
  - Avoid redundant entity loading (`findAll()` on entities with `@ElementCollection` / `EAGER` associations when only IDs, counts, or existence checks are needed).
  - Reuse shared helpers (e.g., `AuthContextUtils`, `StudentAccessResolver`, `NotificationService.createNotificationsBatch`, static `DateTimeFormatter` constants) rather than duplicating logic.
- Ensure null safety and type safety:
  - Prefer compile-time safety over runtime workarounds.
  - Use Spring's `@NonNull` / `@Nullable` (`org.springframework.lang`) consistently on controller path variables, Spring Data repository inputs, and service/security contracts.
  - Extract nullable getters into local variables before null checks so flow-sensitive null narrowing works cleanly, and handle unannotated JRE/third-party boundary returns with `Objects.requireNonNull(...)` or explicit null guards rather than redundant checks on already `@NonNull` parameters (which trigger dead-code warnings).
  - Avoid unbound instance method references (`Entity::getField`, `Double::doubleValue`, `AbstractHttpConfigurer::disable`) over unannotated `Stream<T>`, `Optional<T>`, or `Customizer<T>` descriptors when Eclipse JDT (`Java(67109822)`) flags unchecked `this` receiver conversion; prefer direct local extraction, null-guarded loops, or explicit lambdas instead.
  - Close I/O streams cleanly with `try-with-resources`; use `@ExtendWith(MockitoExtension.class)` rather than unclosed `MockitoAnnotations.openMocks(this)` in tests.
- Follow established Java/Spring Boot & React conventions:
  - Prefer constructor injection (`final` fields) for new components, guard clauses over deep nesting, SLF4J structured logging (`log.*`) instead of `System.out.println` / `printStackTrace()`, and memoized React Context values (`useMemo` + `useCallback`) to prevent unnecessary component-tree re-renders.
  - Do not disable IDE inspections, compiler warnings, null analysis, or ESLint rules to hide issues, and do not add blanket `@SuppressWarnings("null")` annotations to production code.
  - Never use unsafe type casts, meaningless null checks solely to silence warnings, or fabricated fallback values that mask failures.

## 3. Security & Data Integrity Standards

- Enforce backend authentication and fine-grained authorization/ownership checks even when frontend UI hides features (`AuthContextUtils`, `@PreAuthorize`, `StudentAccessResolver`).
- Never weaken security, validation, or tenant isolation for performance, and never expose internal exceptions, stack traces, tokens, or secrets in responses or logs.
- Use version-safe, non-destructive database operations; never execute destructive schema changes against production databases.

## 4. Verification & Completion Workflow

Before declaring any task complete:

1. Check all affected files with available IDE/language-server diagnostics (`jdt.ls`, ESLint, compiler checks) after every modification and resolve all newly introduced errors and warnings cleanly.
2. Review every change for performance, null safety, correctness, security, readability, and maintainability.
3. Compile backend & frontend builds and execute relevant unit/integration tests and linters (`./mvnw.cmd test`, `npm run build`, `npx eslint .`), reporting exact verified counts, limitations, and any external-library false positives transparently.
4. Keep changes focused on the task; preserve unrelated user changes and never commit/push/reset destructively unless explicitly requested.
