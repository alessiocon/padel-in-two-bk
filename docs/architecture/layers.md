# Layer Responsibilities

## Domain Layer

Contains:

- Entities
- Value Objects
- Domain Services
- Domain Events
- Domain Errors
- Aggregate Roots

Must not depend on:

- NestJS
- Database
- External APIs

Structurest:

- domani/entity/[filename.optionalothername].entity.ts
- domain/valueObject/[filename.optionalothername].value.ts
- domain/test/[filename.optionalothername].events.ts
- domain/[filename.optionalothername].errors.ts (there are more file error insert in domain/error/ecc...)
- domain/[filename.optionalothername].events.ts (there are more file event insert in domain/event/ecc...)
- domain/[filename.optionalothername].aggregate.ts

---



## Application Layer

Contains:

- Use Cases
- Commands
- Queries
- Application Services

Responsible for orchestration.

---

## Infrastructure Layer

Contains:

- Repositories
- Database implementations
- External integrations
- Messaging systems

---

## Presentation

Contains:

- Controllers
- DTOs
- Validation
- Guards