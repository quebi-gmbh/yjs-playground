# Yjs Playground

A static React SPA demonstrating Yjs CRDT functionality with interactive snapshot and update management. This playground allows you to explore how Yjs handles document updates, snapshots, and state reconstruction in real-time.

## Features

- **Desynced Collaboration Simulation**: Two independent documents that can be synced or desynced
- **Live YText Editing**: Real-time text input bound to Yjs YText instances
- **Automatic Update Tracking**: Every change generates a binary update (incremental diff) that's automatically captured
- **Snapshot Management**: Create snapshots of the current document state at any point
- **Update Operations**:
  - **Sortable**: Drag-and-drop reordering of updates (affects document state, rebuilds document)
  - **Soft Delete/Restore**: Mark updates as deleted (disabled) instead of removing them permanently - deleted updates are excluded from document state but remain visible for restoration
  - **Mergeable**: Select and merge multiple updates using `Y.mergeUpdates()` (rebuilds document state)
  - **Expandable**: View update content in human-readable JSON format
  - **Visual Indicators**: Deleted updates are visually distinguished with red styling and strike-through
- **Sync/Desync Mode**: 
  - **Synced**: Both documents are synchronized in real-time
    - All operations (delete, merge, reorder) are applied to both documents simultaneously
    - Updates are shared between both documents
  - **Desynced**: Documents operate independently, capturing separate updates
- **Merged Result View**: When desynced, see the final merged state with all non-deleted updates from both documents applied by timestamp order
- **State Reconstruction**: Document state is automatically rebuilt when updates are deleted, merged, or reordered by:
  - Starting from the latest snapshot (if exists) or an empty document
  - Applying only non-deleted updates in their current order
  - Updating the document text to reflect the new state
- **Memory Tracking**: Display memory sizes for current text, individual updates/snapshots, and totals

## Tech Stack

- **React 18** with TypeScript
- **Vite** for build tooling
- **Yjs** for CRDT functionality
- **Tailwind CSS** for styling
- **React Aria Components** for accessible UI components
- **@dnd-kit** for drag-and-drop functionality

## Getting Started

### Prerequisites

- Node.js 18+ 
- pnpm (recommended) or npm/yarn

### Installation

```bash
# Install dependencies
pnpm install
```

### Development

```bash
# Start development server
pnpm dev

# Build for production
pnpm build

# Preview production build
pnpm preview

# Lint code
pnpm lint
```

## Usage

### Desynced Collaboration Mode

1. **Sync checkbox** - Toggle between synced and desynced modes
   - **Synced**: Both documents stay in sync as you type
   - **Desynced**: Documents operate independently, capturing separate updates

2. **Type in either text area** - Each change generates a new incremental update (diff) automatically

3. **Create snapshots** - Click "Create Snapshot" to save the current full state for each document

4. **View updates** - Click "▼" to expand and see the binary update content in JSON format

5. **Reorder updates** - Drag updates to reorder them (document state is automatically rebuilt to reflect the new order)

6. **Select updates** - Check the boxes next to updates you want to merge (deleted updates cannot be selected)

7. **Merge updates** - Click "Merge" to combine selected updates using `Y.mergeUpdates()` (document state is automatically rebuilt)

8. **Delete/Restore updates** - Click "Del" to soft-delete an update (marked as deleted, excluded from state) or "Restore" to re-enable it. Deleted updates are visually distinguished with red styling.

9. **Delete snapshots** - Remove snapshots using the delete buttons

10. **View merged result** - When desynced, the merged result shows the final state with all non-deleted updates from both documents applied in timestamp order

## Project Structure

```
src/
├── AppDual.tsx                  # Dual document collaboration UI
├── App.tsx                      # Original single document component
├── hooks/
│   ├── useDualYjsDocuments.ts  # Dual Yjs document management
│   └── useYjsDocument.ts       # Single Yjs document (original)
├── types.ts                     # TypeScript type definitions
├── utils/
│   ├── storage.ts              # localStorage utilities
│   └── updateFormatter.ts      # Format updates as JSON
├── index.css                    # Tailwind CSS imports
└── main.tsx                     # Application entry point
```

## Deployment

This project is configured for GitHub Pages deployment.

### Automated Deployment

1. Push your code to a GitHub repository
2. Go to repository Settings > Pages
3. Under "Build and deployment", select **"GitHub Actions"** as the source
4. The workflow in `.github/workflows/deploy.yml` will automatically build and deploy
5. Your site will be available at: `https://<username>.github.io/yjs-playground/`

### Manual Deployment

```bash
# Build the project
pnpm build

# Deploy the ./dist directory to your hosting service
```

**Note**: If your repository name differs from `yjs-playground`, update the `base` path in `vite.config.ts`.

## How It Works

### Dual Document Mode

1. **Two YDoc Instances**: The application manages two separate Yjs documents (Doc A and Doc B)

2. **Incremental Updates (Diffs)**: Each change triggers the YDoc `update` event which provides the incremental diff, captured as a binary update

3. **Snapshots**: Snapshots are created using `Y.encodeStateAsUpdate()` to save the complete current state of each document

4. **Synced Mode**: 
   - Changes in one document are immediately applied to the other
   - Updates are shared between both documents
   - Delete, merge, and reorder operations are synchronized to both documents
   - Both documents maintain identical update lists and state

5. **Desynced Mode**:
   - Each document operates independently
   - Updates (diffs) are captured separately for each document
   - Changes don't affect the other document

6. **Merged Result**:
   - Combines all non-deleted updates from both documents
   - Sorts updates by timestamp
   - Applies them in order to compute the final merged state
   - Demonstrates how Yjs CRDTs would merge in real collaboration
   - Deleted updates are excluded from the merged result

7. **Update Operations**:
   - **Reorder**: Changes the order updates are applied - document state is rebuilt from scratch with the new order
   - **Merge**: Combines multiple updates using `Y.mergeUpdates()` - creates a new merged update and rebuilds document state
   - **Soft Delete/Restore**: Marks updates as deleted (disabled) - deleted updates are excluded from document rebuilding but remain in the list for potential restoration. The document state is rebuilt without deleted updates.
   - **State Rebuilding**: All operations (delete, merge, reorder) trigger automatic document state reconstruction:
     - Creates a temporary Yjs document
     - Applies the latest snapshot (if exists) or starts from empty
     - Applies all non-deleted updates in their current order
     - Replaces the actual document content with the rebuilt state

## License

MIT
