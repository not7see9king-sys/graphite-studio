# Changelog

## v0.9.0-beta (Pre-Release Prep - Pending Final Review)

### Core Studio & Visual Canvas (35 Nodes, 33 Validated Presets)
- **35 typed nodes** across Context & Canon, Craft & Structure, Execution & Audit, Office/Notes/Work/Web, and Output & Bridges.
- **One-click Chapter Workflow (`Save & Next`):** Freezes & pins the current `Manuscript & Telemetry Studio` node, saves a snapshot (and writes `chapters/<slug>.md` when a folder is linked), detaches incoming `PROSE` wires, and spawns & wires the next chapter automatically.
- **Sticky Note Node (`stickyNote`) + Full Screen:** Colour-coded visual sticky notes (`Amber`, `Emerald`, `Sky`, `Rose`, `Slate`) with a universal yellow `NOTE` attachment pin that never alters downstream AI prompts or execution.
- **Top-Bar Live Clock + Studio Calendar + Calendar Node (`calendarNode`):** Fully functional offline calendar with `.ics` import/export and live `.ics` feed sync (Google Calendar, Apple Calendar, Thunderbird, Outlook).
- **Billable Work Tracker (`workTracker`) + Invoice Generator (`invoiceNode`):** Built for attorneys, editors, and consultants - tracks 6-minute billable increments, hourly & per-page rates, pages reviewed/created, pushes logged work directly to Calendar, and wires straight into itemized `.docx` / printable HTML invoices.
- **Universal Messaging Hub (`messagingHub`):** Multi-platform connector supporting Discord, Slack, Telegram, WhatsApp Cloud API, Microsoft Teams, Signal, Matrix, and Twilio SMS with Safe Dry Run preview.
- **Right-Click Canvas Menu:** Viewport-clamped main menu and flyouts (never clips off right/bottom edges), `Add Sticky Note` top quick-add default, persistent **Favorites** category (`★`), and user-customisable **Quick Add** slots (`⚡`).

### Themes, Materials, Fonts & Audio
- **Architectural Node Material Finishes:** Added `Machined Graphite`, `Frosted Glass`, `Obsidian Crystal`, `Brushed Metal`, `Walnut Wood`, `Honed Stone`, and `Saddle Leather`.
- **Beta Exclusive Marketplace Pack:** Added **`Graphite (Beta Exclusive Combo)`** - free to claim during Beta (`$19` after v1.0).
- **PC System Font Scanner:** Native Desktop `list_system_fonts` scans installed OS fonts directly into the Style Customizer dropdown.
- **Notifications & Acoustic Chimes:** Pure Web Audio API chimes + optional OS desktop notifications + top-bar mute toggle.

### Reliability, Auth & Engine
- **Instant Persist & Restore:** Debounced 650ms autosave + synchronous `beforeunload`/`pagehide` flush ensures the exact open canvas restores on reopen.
- **Configurable Request Timeout:** Adjustable `30s-900s` timeout (default `180s`) in Engine Settings wired through Rust `reqwest` and Web `fetch`.
- **Native System File & Folder Pickers:** Unified across Import Draft, Load Document, Open Project, Load Spreadsheet, Marketplace Package Import, and Google `client_secret.json`.
- **Beta Account Posture:** Google & Email Sign-In active (`sudobot.work`), pricing tiers displayed for transparency with paid checkout locked until v1.0.
- **Showcases & Docs:** Added [WRITING_WITH_GRAPHITE_FOR_DUMMIES.md](docs/WRITING_WITH_GRAPHITE_FOR_DUMMIES.md), [THE_PHILOSOPHY_OF_WRITING_SHOWCASE.md](docs/THE_PHILOSOPHY_OF_WRITING_SHOWCASE.md), reloadable [the_philosophy_of_writing.graphite.json](docs/showcase/the_philosophy_of_writing.graphite.json), and [SUDOBOT_AUTH_AND_STRIPE_SETUP.md](docs/SUDOBOT_AUTH_AND_STRIPE_SETUP.md).
