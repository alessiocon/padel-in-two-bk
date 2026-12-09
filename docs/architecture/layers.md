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