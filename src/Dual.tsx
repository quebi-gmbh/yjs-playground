import { useState } from 'react';
import { Button, TextField, Label, TextArea, Checkbox } from 'react-aria-components';
import { useDualYjsDocuments } from './hooks/useDualYjsDocuments';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { YjsUpdate, YjsSnapshot } from './types';
import { formatUpdateAsJSON } from './utils/updateFormatter';

interface SortableUpdateItemProps {
  update: YjsUpdate;
  isSelected: boolean;
  isExpanded: boolean;
  onToggleSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
  onDelete: (id: string) => void;
}

function SortableUpdateItem({ update, isSelected, isExpanded, onToggleSelect, onToggleExpand, onDelete }: SortableUpdateItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: update.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isStale = update.isStale || false;
  const isDeleted = update.isDeleted || false;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-lg shadow-sm border ${
        isDeleted
          ? 'bg-red-50 border-red-300 opacity-60'
          : isStale
          ? 'bg-gray-100 border-gray-300 opacity-70'
          : isSelected
          ? 'bg-white border-blue-500 ring-2 ring-blue-200'
          : 'bg-white border-gray-200'
      }`}
    >
      <div className="flex items-center gap-2 p-3">
        <div {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing">
          <svg className={`w-4 h-4 ${isDeleted ? 'text-red-300' : isStale ? 'text-gray-300' : 'text-gray-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8h16M4 16h16" />
          </svg>
        </div>
        
        <Checkbox
          isSelected={isSelected}
          onChange={() => onToggleSelect(update.id)}
          className="flex items-center"
          isDisabled={isDeleted}
        >
          <div className="w-4 h-4 border-2 border-gray-300 rounded flex items-center justify-center">
            {isSelected && (
              <svg className="w-3 h-3 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
            )}
          </div>
        </Checkbox>
        
        <div className="flex-1 min-w-0">
          {isDeleted && (
            <div className="text-xs font-semibold text-red-600 mb-0.5">DELETED</div>
          )}
          {isStale && !isDeleted && (
            <div className="text-xs font-semibold text-gray-500 mb-0.5">STALE</div>
          )}
          <div className={`text-xs ${isDeleted ? 'text-red-500 line-through' : isStale ? 'text-gray-500' : 'text-gray-600'}`}>
            {new Date(update.timestamp).toLocaleTimeString()}
          </div>
          <div className={`text-xs ${isDeleted ? 'text-red-400' : 'text-gray-500'}`}>
            {update.size}b
          </div>
        </div>

        <Button
          onPress={() => onToggleExpand(update.id)}
          className={`px-2 py-1 text-xs ${isDeleted ? 'text-red-500' : isStale ? 'text-gray-500' : 'text-gray-600'} hover:bg-gray-50 rounded transition-colors`}
        >
          {isExpanded ? '▲' : '▼'}
        </Button>
        
        <Button
          onPress={() => onDelete(update.id)}
          className="px-2 py-1 text-xs text-red-600 hover:bg-red-50 rounded transition-colors"
        >
          {isDeleted ? 'Restore' : 'Del'}
        </Button>
      </div>

      {isExpanded && (
        <div className="px-3 pb-3 border-t border-gray-200 pt-3">
          <div className="text-xs font-semibold text-gray-700 mb-2">Update Content:</div>
          <pre className="bg-gray-50 border border-gray-200 rounded p-2 text-xs font-mono overflow-x-auto max-h-60 overflow-y-auto">
            {formatUpdateAsJSON(update)}
          </pre>
        </div>
      )}
    </div>
  );
}

interface SnapshotItemProps {
  snapshot: YjsSnapshot;
  onDelete: (id: string) => void;
}

function SnapshotItem({ snapshot, onDelete }: SnapshotItemProps) {
  return (
    <div className="flex items-center gap-2 p-3 bg-white rounded-lg shadow-sm border border-gray-200">
      <div className="flex-1 min-w-0">
        <div className="text-xs font-medium text-gray-900">Snapshot</div>
        <div className="text-xs text-gray-600">
          {new Date(snapshot.timestamp).toLocaleTimeString()}
        </div>
        <div className="text-xs text-gray-500">{snapshot.size}b</div>
      </div>
      
      <Button
        onPress={() => onDelete(snapshot.id)}
        className="px-2 py-1 text-xs text-red-600 hover:bg-red-50 rounded transition-colors"
      >
        Del
      </Button>
    </div>
  );
}

interface DocumentColumnProps {
  documentId: 'A' | 'B';
  title: string;
  text: string;
  textSize: number;
  updates: YjsUpdate[];
  snapshots: YjsSnapshot[];
  selectedUpdateIds: Set<string>;
  expandedUpdateIds: Set<string>;
  onTextChange: (text: string) => void;
  onCreateSnapshot: () => void;
  onDeleteUpdate: (id: string) => void;
  onDeleteSnapshot: (id: string) => void;
  onToggleUpdateSelection: (id: string) => void;
  onToggleUpdateExpand: (id: string) => void;
  onMergeSelectedUpdates: () => void;
  onReorderUpdates: (newOrder: YjsUpdate[]) => void;
}

function DocumentColumn({
  documentId,
  title,
  text,
  textSize,
  updates,
  snapshots,
  selectedUpdateIds,
  expandedUpdateIds,
  onTextChange,
  onCreateSnapshot,
  onDeleteUpdate,
  onDeleteSnapshot,
  onToggleUpdateSelection,
  onToggleUpdateExpand,
  onMergeSelectedUpdates,
  onReorderUpdates,
}: DocumentColumnProps) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = updates.findIndex((u) => u.id === active.id);
      const newIndex = updates.findIndex((u) => u.id === over.id);
      const newOrder = arrayMove(updates, oldIndex, newIndex);
      onReorderUpdates(newOrder);
    }
  };

  return (
    <div className="space-y-3">
      {/* Text Input */}
      <div className="bg-white rounded-lg shadow-md p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
          <div className="text-xs text-gray-600">
            <span className="font-mono font-semibold">{textSize}</span> bytes
          </div>
        </div>
        
        <TextField className="w-full">
          <Label className="sr-only">Document content</Label>
          <TextArea
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            className="w-full min-h-[200px] px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-y font-mono text-sm"
            placeholder="Start typing..."
          />
        </TextField>
      </div>

      {/* Updates */}
      <div className="bg-white rounded-lg shadow-md p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-900">
            Updates ({updates.length})
          </h3>
          <Button
            onPress={onMergeSelectedUpdates}
            isDisabled={selectedUpdateIds.size < 2}
            className={`px-2 py-1 text-xs rounded-lg font-medium transition-colors ${
              selectedUpdateIds.size >= 2
                ? 'bg-blue-600 text-white hover:bg-blue-700'
                : 'bg-gray-200 text-gray-400 cursor-not-allowed'
            }`}
          >
            Merge ({selectedUpdateIds.size})
          </Button>
        </div>

        {updates.length === 0 ? (
          <div className="text-center py-6 text-gray-500 text-xs">
            No updates yet
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={updates.map(u => u.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-2 max-h-[400px] overflow-y-auto">
                {updates.map((update) => (
                  <SortableUpdateItem
                    key={`${documentId}-${update.id}`}
                    update={update}
                    isSelected={selectedUpdateIds.has(update.id)}
                    isExpanded={expandedUpdateIds.has(update.id)}
                    onToggleSelect={onToggleUpdateSelection}
                    onToggleExpand={onToggleUpdateExpand}
                    onDelete={onDeleteUpdate}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {/* Snapshots */}
      <div className="bg-white rounded-lg shadow-md p-4">
        <h3 className="text-sm font-semibold text-gray-900 mb-3">
          Snapshots ({snapshots.length})
        </h3>

        <Button
          onPress={onCreateSnapshot}
          className="w-full mb-3 px-3 py-2 bg-green-600 text-white text-xs rounded-lg font-medium hover:bg-green-700 transition-colors"
        >
          Create Snapshot
        </Button>

        {snapshots.length === 0 ? (
          <div className="text-center py-4 text-gray-500 text-xs">
            No snapshots
          </div>
        ) : (
          <div className="space-y-2 max-h-[300px] overflow-y-auto">
            {snapshots.map((snapshot) => (
              <SnapshotItem
                key={`${documentId}-${snapshot.id}`}
                snapshot={snapshot}
                onDelete={onDeleteSnapshot}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AppDual() {
  const {
    docA,
    docB,
    mergedText,
    mergedTextSize,
    mergeHistory,
    isSynced,
    handleTextChangeA,
    handleTextChangeB,
    createSnapshotA,
    createSnapshotB,
    deleteUpdateA,
    deleteUpdateB,
    deleteSnapshotA,
    deleteSnapshotB,
    toggleUpdateSelectionA,
    toggleUpdateSelectionB,
    mergeSelectedUpdatesA,
    mergeSelectedUpdatesB,
    reorderUpdatesA,
    reorderUpdatesB,
    toggleSync,
  } = useDualYjsDocuments();

  const [expandedUpdateIdsA, setExpandedUpdateIdsA] = useState<Set<string>>(new Set());
  const [expandedUpdateIdsB, setExpandedUpdateIdsB] = useState<Set<string>>(new Set());

  const toggleUpdateExpandA = (id: string) => {
    setExpandedUpdateIdsA(prev => {
      const updated = new Set(prev);
      if (updated.has(id)) {
        updated.delete(id);
      } else {
        updated.add(id);
      }
      return updated;
    });
  };

  const toggleUpdateExpandB = (id: string) => {
    setExpandedUpdateIdsB(prev => {
      const updated = new Set(prev);
      if (updated.has(id)) {
        updated.delete(id);
      } else {
        updated.add(id);
      }
      return updated;
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="container mx-auto px-4 py-6 max-w-[1800px]">
        <header className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Yjs Playground - Desynced Collaboration</h1>
          <p className="text-gray-600 text-sm">
            Simulate two collaborators with sync/desync capability
          </p>
        </header>

        {/* Sync Checkbox */}
        <div className="bg-white rounded-lg shadow-md p-4 mb-6">
          <Checkbox
            isSelected={isSynced}
            onChange={toggleSync}
            className="flex items-center gap-3"
          >
            <div className="w-6 h-6 border-2 border-gray-300 rounded flex items-center justify-center">
              {isSynced && (
                <svg className="w-5 h-5 text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
              )}
            </div>
            <span className="text-lg font-medium text-gray-900">
              {isSynced ? '🔗 Documents Synced' : '🔓 Documents Desynced'}
            </span>
          </Checkbox>
          <p className="text-xs text-gray-500 mt-2 ml-9">
            {isSynced
              ? 'Both documents are synchronized. Changes in one appear in the other immediately.'
              : 'Documents are independent. Updates are captured separately for merging.'}
          </p>
        </div>

        {/* Two Document Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <DocumentColumn
            documentId="A"
            title="Document A"
            text={docA.text}
            textSize={docA.textSize}
            updates={docA.updates}
            snapshots={docA.snapshots}
            selectedUpdateIds={docA.selectedUpdateIds}
            expandedUpdateIds={expandedUpdateIdsA}
            onTextChange={handleTextChangeA}
            onCreateSnapshot={createSnapshotA}
            onDeleteUpdate={deleteUpdateA}
            onDeleteSnapshot={deleteSnapshotA}
            onToggleUpdateSelection={toggleUpdateSelectionA}
            onToggleUpdateExpand={toggleUpdateExpandA}
            onMergeSelectedUpdates={mergeSelectedUpdatesA}
            onReorderUpdates={reorderUpdatesA}
          />

          <DocumentColumn
            documentId="B"
            title="Document B"
            text={docB.text}
            textSize={docB.textSize}
            updates={docB.updates}
            snapshots={docB.snapshots}
            selectedUpdateIds={docB.selectedUpdateIds}
            expandedUpdateIds={expandedUpdateIdsB}
            onTextChange={handleTextChangeB}
            onCreateSnapshot={createSnapshotB}
            onDeleteUpdate={deleteUpdateB}
            onDeleteSnapshot={deleteSnapshotB}
            onToggleUpdateSelection={toggleUpdateSelectionB}
            onToggleUpdateExpand={toggleUpdateExpandB}
            onMergeSelectedUpdates={mergeSelectedUpdatesB}
            onReorderUpdates={reorderUpdatesB}
          />
        </div>

        {/* Merged Result */}
        {!isSynced && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-gray-900">
                Merged Result (Sorted by Timestamp)
              </h2>
              <div className="text-sm text-gray-600">
                Size: <span className="font-mono font-semibold">{mergedTextSize}</span> bytes
              </div>
            </div>
            
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 font-mono text-sm min-h-[150px] whitespace-pre-wrap mb-4">
              {mergedText || <span className="text-gray-400">Empty document</span>}
            </div>

            {/* Merge History */}
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-gray-900 mb-3">
                Merge History (Snapshot + Updates Applied)
              </h3>
              <div className="space-y-2 max-h-[300px] overflow-y-auto">
                {/* Snapshot */}
                {mergeHistory.snapshot ? (
                  <div
                    className={`p-3 rounded-lg border-2 ${
                      mergeHistory.snapshotOrigin === 'A'
                        ? 'bg-blue-50 border-blue-300'
                        : 'bg-purple-50 border-purple-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-1 rounded text-xs font-semibold ${
                          mergeHistory.snapshotOrigin === 'A'
                            ? 'bg-blue-200 text-blue-800'
                            : 'bg-purple-200 text-purple-800'
                        }`}
                      >
                        SNAPSHOT ({mergeHistory.snapshotOrigin})
                      </span>
                      <span className="text-xs text-gray-600">
                        {new Date(mergeHistory.snapshot.timestamp).toLocaleTimeString()}
                      </span>
                      <span className="text-xs text-gray-500 ml-auto">
                        {mergeHistory.snapshot.size}b
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-lg border-2 border-gray-200 bg-gray-50">
                    <div className="text-xs text-gray-500">No snapshot used</div>
                  </div>
                )}

                {/* Updates */}
                {mergeHistory.updates.length > 0 ? (
                  mergeHistory.updates.map((update) => (
                    <div
                      key={`${update.origin}-${update.id}`}
                      className={`p-3 rounded-lg border ${
                        update.origin === 'A'
                          ? 'bg-blue-50 border-blue-200'
                          : 'bg-purple-50 border-purple-200'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-1 rounded text-xs font-semibold ${
                            update.origin === 'A'
                              ? 'bg-blue-200 text-blue-800'
                              : 'bg-purple-200 text-purple-800'
                          }`}
                        >
                          UPDATE ({update.origin})
                        </span>
                        <span className="text-xs text-gray-600">
                          {new Date(update.timestamp).toLocaleTimeString()}
                        </span>
                        <span className="text-xs text-gray-500 ml-auto">
                          {update.size}b
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-3 rounded-lg border border-gray-200 bg-gray-50">
                    <div className="text-xs text-gray-500">No updates applied</div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-4 text-sm">
              <div className="bg-blue-50 rounded-lg p-3">
                <div className="text-gray-600 mb-1">Doc A Updates</div>
                <div className="font-mono font-semibold text-gray-900">
                  {docA.updates.reduce((sum, u) => sum + u.size, 0)} bytes
                </div>
              </div>
              <div className="bg-purple-50 rounded-lg p-3">
                <div className="text-gray-600 mb-1">Doc B Updates</div>
                <div className="font-mono font-semibold text-gray-900">
                  {docB.updates.reduce((sum, u) => sum + u.size, 0)} bytes
                </div>
              </div>
              <div className="bg-green-50 rounded-lg p-3">
                <div className="text-gray-600 mb-1">Total Updates</div>
                <div className="font-mono font-semibold text-gray-900">
                  {docA.updates.length + docB.updates.length}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AppDual;

