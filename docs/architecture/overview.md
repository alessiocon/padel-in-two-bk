# Architecture Overview

## Purpose

This project is built following Domain-Driven Design (DDD) principles and a Clean Architecture approach.

The goal is to keep business logic isolated from infrastructure concerns while maintaining clear module boundaries and high maintainability.

---

## Architectural Style

The application follows:

- Domain-Driven Design (DDD)
- Clean Architecture
- Modular Monolith
- Event-Driven Integration between modules

---

## Core Principles

### Bounded Contexts

The system is divided into bounded contexts.

Each context owns:

- its domain model
- its application services
- its repositories
- its infrastructure implementations

Contexts must remain independent whenever possible.

---

### Aggregate Roots

Aggregate Roots are responsible for enforcing business invariants.

Entities inside the aggregate must not modify each other directly without going through the root.

---

### Rich Domain Model

Business behavior belongs inside domain objects.

Avoid anemic models containing only data.

---

### Dependency Direction

Dependencies always point inward:

Infrastructure
→ Application
→ Domain

The Domain layer must never depend on external frameworks.

---

### Domain Events

Communication across bounded contexts should happen through domain events whenever possible.

Direct coupling between modules should be avoided.

## Other links for basic documentation

Always read and follow:

- docs/architecture/layers.md
- docs/architecture/bounded-contexts.md
