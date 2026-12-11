# Trino Query Plan Visualizer

A fast, client-side **Trino Query Plan Visualizer** (React + TypeScript + Vite + Tailwind CSS) that ingests `/v1/query/<queryId>` JSON exports up to **100 MB** inside a Web Worker and exposes deep performance telemetry far beyond the built-in Trino Web UI.

## Key Features

- **100 MB Web Worker Engine**: Parses large Trino JSON exports off the main thread, distilling heavy per-task pipeline arrays into compact summaries while preserving full stage/operator telemetry (`Trino 4xx` and legacy `Trino 3xx` `outputStage` formats).
- **Interactive Stages + Operators DAG**: Expandable stage containers (`StageGroupNode`) and compact macro view (`Stages Only`), data-weighted edges (`Bytes + Rows`, `Rows Only`, `Clean`), `Data Flow ↑` / `Top-Down ↓` layout toggle, and instant operator/column/table search-to-focus.
- **9-Metric Perceptual Heatmap**: Color-codes stages and plan nodes by `CPU Time`, `Wall / Scheduled Time`, `Blocked Time`, `Peak Memory`, `Physical Input`, `Network / Shuffle`, `Spilled Data`, `Row Amplification`, and `Driver / Task Skew`.
- **Auto-Detected Hotspots**: Flags OOM / task failures, severe task skew (`max / median`), top resource consumers, join row explosions, ineffective Dynamic Filters (`ALL`), wasted CPU from FTE retries, and Full GC pressure.
- **Deep Operator & Stage Inspectors**:
  - `OperatorInspector`: Built-in bilingual (`EN / RU`) Trino node & runtime operator documentation ("What this node does" + "Watch for" performance tips), descriptor predicates, expressions, Optimizer Estimates vs Actuals, CPU phase breakdown (`addInput` / `getOutput` / `finish` / `blocked`), SVG `CPU & Scheduled Time Over Time` chart, percentile whisker distributions (`min/p25/p50/p75/p95/p99/max`), and `connectorMetrics`.
  - `StageInspector`: Partitioning schemes, GC summary, interactive `TaskDistributionChart`, and sortable task table with expandable failure chains & stack traces.
- **SQL & Table Lineage**: Formatted/Raw Trino SQL with syntax highlighting, Input Table cards with Iceberg connector metadata (`snapshotId`, `partitionFields`, `totalRecords`, `totalDataFiles`, delete files), Output Table column lineage, referenced tables, and routines.
- **Deep Dive & Metadata**: Failure diagnostics, Stage Wall-Clock Timeline (Gantt), sortable All Plan Operators table (click any row to jump directly to that node in the graph), Worker Nodes health/GC table, Dynamic Filters, Optimizer Rules, External Exchange / FTE metrics, Query Phase Timings, and parsed `session` / `clientInfo` metadata.

---

## Screenshots

### Interactive Plan Graph (Stages + Operators) & Heatmap
Switchable 9-metric heatmap, expandable stage containers, weighted shuffle edges, and auto-detected hotspot pills at the top.

![Interactive Plan Graph with Heatmap](docs/screenshots/plan-graph.png)

### Plan Node Inspector — Built-in Trino Operator Docs (`EN / RU`) & Semantics
Every plan node explains what it does, what bottlenecks to watch for, and shows exact descriptors, expressions, and estimates.

![Plan Node Inspector with Built-in Operator Docs](docs/screenshots/operator-inspector-docs.png)

### Plan Node Inspector — Runtime Telemetry, Time-Series & Distributions
CPU phase breakdown (`addInput` / `getOutput` / `finish` / `blocked`), `CPU & Scheduled Time Over Time` chart, and percentile whisker plots.

![Plan Node Inspector Runtime Telemetry](docs/screenshots/operator-inspector.png)

### Stage Inspector — Task Skew & OOM Outlier Detection
Visualizes task-level Peak Memory / CPU / Elapsed / GC skew with median reference lines and expandable task failure stack traces.

![Stage Inspector with Task Skew Distribution](docs/screenshots/stage-skew.png)

### SQL & Iceberg Table Metadata
Formatted & syntax-highlighted Trino SQL alongside connector metadata (Iceberg snapshot IDs, partition fields, file & delete counts, column lineage).

![SQL and Iceberg Table Metadata](docs/screenshots/sql-tables.png)

### Deep Dive & Metadata — OOM Diagnostics, Stage Gantt & Operators Table
Failure root-cause chain, stage wall-clock critical path timeline, and click-to-jump operator table.

![Deep Dive Failure Diagnostics and Stage Gantt Timeline](docs/screenshots/deep-dive.png)

---

## Docker Quick Start

Using Docker Compose:

```bash
docker compose up -d --build
```

Then open [http://localhost:8080](http://localhost:8080) (override host port via `PORT=3000 docker compose up -d --build`).

Or build and run directly with Docker:

```bash
docker build -t trino-plan-visualizer .
docker run -d -p 8080:80 --name trino-plan-visualizer trino-plan-visualizer
```

---

## Local Development

```bash
npm install
npm run dev
```

Run checks and tests:

```bash
npm run typecheck
npm test
npm run build
```

---

## Exporting a Query Plan JSON from Trino

Fetch the query JSON directly from your Trino Coordinator API (or save it from the Trino Web UI):

```bash
curl -s "http://<trino-coordinator>:8080/v1/query/<query_id>?pretty" -o plan.json
```

Drag and drop `plan.json` onto the landing page — everything runs locally in your browser and never leaves your machine.
