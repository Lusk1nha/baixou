//! IPC commands, one module per area, one command per `Gateway` method (`src/shared/gateway/types.ts`). Commands
//! are thin: parse the input DTO, call a use case or a query, map the result. DTOs that are not read-side query
//! results live next to the command that uses them.

pub mod alerts;
pub mod flights;
pub mod items;
pub mod pages;
pub mod settings;
pub mod stores;
pub mod update;
