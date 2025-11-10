import { useState, useEffect, useCallback, useRef } from 'react';
import * as Y from 'yjs';
import { YjsUpdate, YjsSnapshot } from '../types';

interface DocumentState {
  text: string;
  updates: YjsUpdate[];
  snapshots: YjsSnapshot[];
  selectedUpdateIds: Set<string>;
  textSize: number;
}

export function useDualYjsDocuments() {
  // Document A state
  const [docAState, setDocAState] = useState<DocumentState>({
    text: '',
    updates: [],
    snapshots: [],
    selectedUpdateIds: new Set(),
    textSize: 0,
  });

  // Document B state
  const [docBState, setDocBState] = useState<DocumentState>({
    text: '',
    updates: [],
    snapshots: [],
    selectedUpdateIds: new Set(),
    textSize: 0,
  });

  // Merged document state
  const [mergedText, setMergedText] = useState('');
  const [mergedTextSize, setMergedTextSize] = useState(0);
  const [mergeHistory, setMergeHistory] = useState<{
    snapshot: YjsSnapshot | null;
    snapshotOrigin: 'A' | 'B' | null;
    updates: YjsUpdate[];
  }>({
    snapshot: null,
    snapshotOrigin: null,
    updates: [],
  });
  
  // Sync state
  const [isSynced, setIsSynced] = useState(true);
  const isSyncedRef = useRef(isSynced);

  // Refs for YDocs
  const ydocARef = useRef<Y.Doc | null>(null);
  const ytextARef = useRef<Y.Text | null>(null);
  const ydocBRef = useRef<Y.Doc | null>(null);
  const ytextBRef = useRef<Y.Text | null>(null);
  const isApplyingUpdateA = useRef(false);
  const isApplyingUpdateB = useRef(false);

  // Update sync ref when state changes
  useEffect(() => {
    isSyncedRef.current = isSynced;
  }, [isSynced]);

  // Initialize both documents
  useEffect(() => {
    const ydocA = new Y.Doc();
    const ytextA = ydocA.getText('content');
    const ydocB = new Y.Doc();
    const ytextB = ydocB.getText('content');

    ydocARef.current = ydocA;
    ytextARef.current = ytextA;
    ydocBRef.current = ydocB;
    ytextBRef.current = ytextB;

    // Text observer for Doc A
    const textObserverA = () => {
      if (!isApplyingUpdateA.current) {
        const currentText = ytextA.toString();
        setDocAState(prev => ({
          ...prev,
          text: currentText,
          textSize: new TextEncoder().encode(currentText).length,
        }));
        
        // If synced, update doc B by syncing the entire state
        if (isSyncedRef.current && !isApplyingUpdateB.current) {
          isApplyingUpdateB.current = true;
          const stateVector = Y.encodeStateVector(ydocB);
          const diff = Y.encodeStateAsUpdate(ydocA, stateVector);
          Y.applyUpdate(ydocB, diff);
          
          // Manually update docB state since textObserverB is blocked
          const docBText = ytextB.toString();
          setDocBState(prev => ({
            ...prev,
            text: docBText,
            textSize: new TextEncoder().encode(docBText).length,
          }));
          
          isApplyingUpdateB.current = false;
        }
      }
    };

    // Text observer for Doc B
    const textObserverB = () => {
      if (!isApplyingUpdateB.current) {
        const currentText = ytextB.toString();
        setDocBState(prev => ({
          ...prev,
          text: currentText,
          textSize: new TextEncoder().encode(currentText).length,
        }));
        
        // If synced, update doc A by syncing the entire state
        if (isSyncedRef.current && !isApplyingUpdateA.current) {
          isApplyingUpdateA.current = true;
          const stateVector = Y.encodeStateVector(ydocA);
          const diff = Y.encodeStateAsUpdate(ydocB, stateVector);
          Y.applyUpdate(ydocA, diff);
          
          // Manually update docA state since textObserverA is blocked
          const docAText = ytextA.toString();
          setDocAState(prev => ({
            ...prev,
            text: docAText,
            textSize: new TextEncoder().encode(docAText).length,
          }));
          
          isApplyingUpdateA.current = false;
        }
      }
    };

    // Update handler for Doc A (captures diffs)
    const updateHandlerA = (update: Uint8Array, origin: any) => {
      if (!isApplyingUpdateA.current && origin !== 'load') {
        const newUpdate: YjsUpdate = {
          id: crypto.randomUUID(),
          data: update,
          timestamp: Date.now(),
          size: update.length,
          origin: 'A',
        };
        
        if (isSyncedRef.current) {
          // When synced, add to both update lists
          setDocAState(prev => ({
            ...prev,
            updates: [...prev.updates, newUpdate],
          }));
          setDocBState(prev => ({
            ...prev,
            updates: [...prev.updates, newUpdate],
          }));
        } else {
          // When desynced, only add to Doc A
          setDocAState(prev => ({
            ...prev,
            updates: [...prev.updates, newUpdate],
          }));
        }
      }
    };

    // Update handler for Doc B (captures diffs)
    const updateHandlerB = (update: Uint8Array, origin: any) => {
      if (!isApplyingUpdateB.current && origin !== 'load') {
        const newUpdate: YjsUpdate = {
          id: crypto.randomUUID(),
          data: update,
          timestamp: Date.now(),
          size: update.length,
          origin: 'B',
        };
        
        if (isSyncedRef.current) {
          // When synced, add to both update lists
          setDocAState(prev => ({
            ...prev,
            updates: [...prev.updates, newUpdate],
          }));
          setDocBState(prev => ({
            ...prev,
            updates: [...prev.updates, newUpdate],
          }));
        } else {
          // When desynced, only add to Doc B
          setDocBState(prev => ({
            ...prev,
            updates: [...prev.updates, newUpdate],
          }));
        }
      }
    };

    ytextA.observe(textObserverA);
    ytextB.observe(textObserverB);
    ydocA.on('update', updateHandlerA);
    ydocB.on('update', updateHandlerB);

    return () => {
      ytextA.unobserve(textObserverA);
      ytextB.unobserve(textObserverB);
      ydocA.off('update', updateHandlerA);
      ydocB.off('update', updateHandlerB);
      ydocA.destroy();
      ydocB.destroy();
    };
  }, []); // Only initialize once
  // Compute merged result by merging lists, sorting by timestamp, then applying
  const computeMergedResult = useCallback(() => {
    const mergedDoc = new Y.Doc();
    
    // Step 1: Find the most recent snapshot from either doc
    const allSnapshots = [
      ...docAState.snapshots.map(s => ({ ...s, origin: 'A' as const })),
      ...docBState.snapshots.map(s => ({ ...s, origin: 'B' as const })),
    ].sort((a, b) => b.timestamp - a.timestamp); // Sort descending
    
    const latestSnapshotWithOrigin = allSnapshots[0];
    let snapshotTimestamp = 0;
    let snapshotOrigin: 'A' | 'B' | null = null;
    
    // Apply the latest snapshot if it exists
    if (latestSnapshotWithOrigin) {
      try {
        Y.applyUpdate(mergedDoc, latestSnapshotWithOrigin.data);
        snapshotTimestamp = latestSnapshotWithOrigin.timestamp;
        snapshotOrigin = latestSnapshotWithOrigin.origin;
      } catch (error) {
        console.error('Failed to apply snapshot in merge:', error);
      }
    }
    
    // Step 2: Merge update lists from both docs (only updates after the snapshot, skip deleted)
    // Deduplicate by ID since synced updates appear in both lists
    const updatesMap = new Map<string, YjsUpdate>();
    
    docAState.updates
      .filter(u => u.timestamp > snapshotTimestamp && !u.isDeleted)
      .forEach(u => updatesMap.set(u.id, u));
    
    docBState.updates
      .filter(u => u.timestamp > snapshotTimestamp && !u.isDeleted)
      .forEach(u => updatesMap.set(u.id, u));
    
    const allUpdates = Array.from(updatesMap.values());
    
    // Step 3: Sort by timestamp
    allUpdates.sort((a, b) => a.timestamp - b.timestamp);

    // Step 4: Apply updates in timestamp order on top of the snapshot
    for (const update of allUpdates) {
      try {
        Y.applyUpdate(mergedDoc, update.data);
      } catch (error) {
        console.error('Failed to apply update in merge:', error);
      }
    }

    const mergedYText = mergedDoc.getText('content');
    const resultText = mergedYText.toString();
    setMergedText(resultText);
    setMergedTextSize(new TextEncoder().encode(resultText).length);
    
    // Store merge history
    setMergeHistory({
      snapshot: latestSnapshotWithOrigin || null,
      snapshotOrigin,
      updates: allUpdates,
    });
    
    mergedDoc.destroy();
  }, [docAState.updates, docAState.snapshots, docBState.updates, docBState.snapshots]);

  // Mark updates as stale if they're older than the latest snapshot
  const markStaleUpdates = useCallback((updates: YjsUpdate[], snapshots: YjsSnapshot[]): YjsUpdate[] => {
    if (snapshots.length === 0) {
      return updates.map(u => ({ ...u, isStale: false, isDeleted: u.isDeleted || false }));
    }
    
    const latestSnapshot = snapshots.reduce((latest, current) => 
      current.timestamp > latest.timestamp ? current : latest
    );
    
    return updates.map(u => ({
      ...u,
      isStale: u.timestamp <= latestSnapshot.timestamp,
      isDeleted: u.isDeleted || false
    }));
  }, []);

  // Recompute Doc A state from snapshot + updates when in synced mode
  const recomputeDocAState = useCallback(() => {
    if (!ydocARef.current || !ytextARef.current) return;
    
    const tempDoc = new Y.Doc();
    const latestSnapshot = docAState.snapshots.length > 0 
      ? docAState.snapshots.reduce((latest, current) => 
          current.timestamp > latest.timestamp ? current : latest
        )
      : null;
    
    let snapshotTimestamp = 0;
    
    // Apply latest snapshot
    if (latestSnapshot) {
      try {
        Y.applyUpdate(tempDoc, latestSnapshot.data);
        snapshotTimestamp = latestSnapshot.timestamp;
      } catch (error) {
        console.error('Failed to apply snapshot for Doc A:', error);
      }
    }
    
    // Apply updates after snapshot
    const updatesToApply = docAState.updates.filter(u => u.timestamp > snapshotTimestamp);
    for (const update of updatesToApply) {
      try {
        Y.applyUpdate(tempDoc, update.data);
      } catch (error) {
        console.error('Failed to apply update for Doc A:', error);
      }
    }
    
    // Update the actual ydoc
    isApplyingUpdateA.current = true;
    const stateVector = Y.encodeStateVector(ydocARef.current);
    const diff = Y.encodeStateAsUpdate(tempDoc, stateVector);
    Y.applyUpdate(ydocARef.current, diff);
    
    const text = ytextARef.current.toString();
    const updatesWithStale = markStaleUpdates(docAState.updates, docAState.snapshots);
    
    setDocAState(prev => ({
      ...prev,
      text,
      textSize: new TextEncoder().encode(text).length,
      updates: updatesWithStale,
    }));
    
    isApplyingUpdateA.current = false;
    tempDoc.destroy();
  }, [docAState.updates, docAState.snapshots, markStaleUpdates]);

  // Recompute Doc B state from snapshot + updates when in synced mode
  const recomputeDocBState = useCallback(() => {
    if (!ydocBRef.current || !ytextBRef.current) return;
    
    const tempDoc = new Y.Doc();
    const latestSnapshot = docBState.snapshots.length > 0 
      ? docBState.snapshots.reduce((latest, current) => 
          current.timestamp > latest.timestamp ? current : latest
        )
      : null;
    
    let snapshotTimestamp = 0;
    
    // Apply latest snapshot
    if (latestSnapshot) {
      try {
        Y.applyUpdate(tempDoc, latestSnapshot.data);
        snapshotTimestamp = latestSnapshot.timestamp;
      } catch (error) {
        console.error('Failed to apply snapshot for Doc B:', error);
      }
    }
    
    // Apply updates after snapshot
    const updatesToApply = docBState.updates.filter(u => u.timestamp > snapshotTimestamp);
    for (const update of updatesToApply) {
      try {
        Y.applyUpdate(tempDoc, update.data);
      } catch (error) {
        console.error('Failed to apply update for Doc B:', error);
      }
    }
    
    // Update the actual ydoc
    isApplyingUpdateB.current = true;
    const stateVector = Y.encodeStateVector(ydocBRef.current);
    const diff = Y.encodeStateAsUpdate(tempDoc, stateVector);
    Y.applyUpdate(ydocBRef.current, diff);
    
    const text = ytextBRef.current.toString();
    const updatesWithStale = markStaleUpdates(docBState.updates, docBState.snapshots);
    
    setDocBState(prev => ({
      ...prev,
      text,
      textSize: new TextEncoder().encode(text).length,
      updates: updatesWithStale,
    }));
    
    isApplyingUpdateB.current = false;
    tempDoc.destroy();
  }, [docBState.updates, docBState.snapshots, markStaleUpdates]);

  // Recompute document states when snapshots are created in synced mode
  const snapshotTimestampsARef = useRef<string>('');
  const snapshotTimestampsBRef = useRef<string>('');

  useEffect(() => {
    if (isSynced && docAState.snapshots.length > 0) {
      const timestampsKey = docAState.snapshots.map(s => s.timestamp).join(',');
      if (timestampsKey !== snapshotTimestampsARef.current) {
        snapshotTimestampsARef.current = timestampsKey;
        recomputeDocAState();
      }
    } else if (isSynced) {
      // Mark updates as stale even without snapshots
      const updatesWithStale = docAState.updates.map(u => ({ ...u, isStale: false }));
      const needsUpdate = docAState.updates.some(u => u.isStale !== false);
      if (needsUpdate) {
        setDocAState(prev => ({
          ...prev,
          updates: updatesWithStale,
        }));
      }
    }
  }, [isSynced, docAState.snapshots, docAState.updates, recomputeDocAState]);

  useEffect(() => {
    if (isSynced && docBState.snapshots.length > 0) {
      const timestampsKey = docBState.snapshots.map(s => s.timestamp).join(',');
      if (timestampsKey !== snapshotTimestampsBRef.current) {
        snapshotTimestampsBRef.current = timestampsKey;
        recomputeDocBState();
      }
    } else if (isSynced) {
      // Mark updates as stale even without snapshots
      const updatesWithStale = docBState.updates.map(u => ({ ...u, isStale: false }));
      const needsUpdate = docBState.updates.some(u => u.isStale !== false);
      if (needsUpdate) {
        setDocBState(prev => ({
          ...prev,
          updates: updatesWithStale,
        }));
      }
    }
  }, [isSynced, docBState.snapshots, docBState.updates, recomputeDocBState]);

  // Recompute merged result when updates or snapshots change
  useEffect(() => {
    if (!isSynced) {
      computeMergedResult();
    }
  }, [docAState.updates, docAState.snapshots, docBState.updates, docBState.snapshots, isSynced, computeMergedResult]);

  // Handle text change for Doc A
  const handleTextChangeA = useCallback((newText: string) => {
    if (!ytextARef.current || !ydocARef.current) return;
    
    const ytext = ytextARef.current;
    const currentText = ytext.toString();
    
    if (newText === currentText) return;
    
    ydocARef.current.transact(() => {
      if (newText.length < currentText.length) {
        ytext.delete(newText.length, currentText.length - newText.length);
      } else if (newText.length > currentText.length) {
        const added = newText.slice(currentText.length);
        ytext.insert(currentText.length, added);
      } else {
        let i = 0;
        while (i < newText.length && newText[i] === currentText[i]) {
          i++;
        }
        if (i < newText.length) {
          ytext.delete(i, currentText.length - i);
          ytext.insert(i, newText.slice(i));
        }
      }
    });
  }, []);

  // Handle text change for Doc B
  const handleTextChangeB = useCallback((newText: string) => {
    if (!ytextBRef.current || !ydocBRef.current) return;
    
    const ytext = ytextBRef.current;
    const currentText = ytext.toString();
    
    if (newText === currentText) return;
    
    ydocBRef.current.transact(() => {
      if (newText.length < currentText.length) {
        ytext.delete(newText.length, currentText.length - newText.length);
      } else if (newText.length > currentText.length) {
        const added = newText.slice(currentText.length);
        ytext.insert(currentText.length, added);
      } else {
        let i = 0;
        while (i < newText.length && newText[i] === currentText[i]) {
          i++;
        }
        if (i < newText.length) {
          ytext.delete(i, currentText.length - i);
          ytext.insert(i, newText.slice(i));
        }
      }
    });
  }, []);

  // Helper function to rebuild Doc A from updates and snapshots
  const rebuildDocA = useCallback((updates: YjsUpdate[], snapshots: YjsSnapshot[]): string => {
    if (!ydocARef.current || !ytextARef.current) return '';
    
    // Build document state from scratch in temp doc
    const tempDoc = new Y.Doc();
    const latestSnapshot = snapshots.length > 0 
      ? snapshots.reduce((latest, current) => 
          current.timestamp > latest.timestamp ? current : latest
        )
      : null;
    
    let snapshotTimestamp = 0;
    
    // Apply latest snapshot if exists
    if (latestSnapshot) {
      try {
        Y.applyUpdate(tempDoc, latestSnapshot.data);
        snapshotTimestamp = latestSnapshot.timestamp;
      } catch (error) {
        console.error('Failed to apply snapshot for Doc A:', error);
      }
    }
    
    // Apply updates after snapshot (skip deleted updates)
    const updatesToApply = updates.filter(u => u.timestamp > snapshotTimestamp && !u.isDeleted);
    for (const update of updatesToApply) {
      try {
        Y.applyUpdate(tempDoc, update.data);
      } catch (error) {
        console.error('Failed to apply update for Doc A:', error);
      }
    }
    
    // Get the rebuilt text content
    const tempYText = tempDoc.getText('content');
    const newText = tempYText.toString();
    
    // Update the actual ydoc by clearing and inserting new content
    isApplyingUpdateA.current = true;
    
    ydocARef.current.transact(() => {
      const currentLength = ytextARef.current!.length;
      if (currentLength > 0) {
        ytextARef.current!.delete(0, currentLength);
      }
      if (newText.length > 0) {
        ytextARef.current!.insert(0, newText);
      }
    });
    
    isApplyingUpdateA.current = false;
    tempDoc.destroy();
    
    return newText;
  }, []);

  // Helper function to rebuild Doc B from updates and snapshots
  const rebuildDocB = useCallback((updates: YjsUpdate[], snapshots: YjsSnapshot[]): string => {
    if (!ydocBRef.current || !ytextBRef.current) return '';
    
    // Build document state from scratch in temp doc
    const tempDoc = new Y.Doc();
    const latestSnapshot = snapshots.length > 0 
      ? snapshots.reduce((latest, current) => 
          current.timestamp > latest.timestamp ? current : latest
        )
      : null;
    
    let snapshotTimestamp = 0;
    
    // Apply latest snapshot if exists
    if (latestSnapshot) {
      try {
        Y.applyUpdate(tempDoc, latestSnapshot.data);
        snapshotTimestamp = latestSnapshot.timestamp;
      } catch (error) {
        console.error('Failed to apply snapshot for Doc B:', error);
      }
    }
    
    // Apply updates after snapshot (skip deleted updates)
    const updatesToApply = updates.filter(u => u.timestamp > snapshotTimestamp && !u.isDeleted);
    for (const update of updatesToApply) {
      try {
        Y.applyUpdate(tempDoc, update.data);
      } catch (error) {
        console.error('Failed to apply update for Doc B:', error);
      }
    }
    
    // Get the rebuilt text content
    const tempYText = tempDoc.getText('content');
    const newText = tempYText.toString();
    
    // Update the actual ydoc by clearing and inserting new content
    isApplyingUpdateB.current = true;
    
    ydocBRef.current.transact(() => {
      const currentLength = ytextBRef.current!.length;
      if (currentLength > 0) {
        ytextBRef.current!.delete(0, currentLength);
      }
      if (newText.length > 0) {
        ytextBRef.current!.insert(0, newText);
      }
    });
    
    isApplyingUpdateB.current = false;
    tempDoc.destroy();
    
    return newText;
  }, []);

  // Create snapshot for Doc A
  const createSnapshotA = useCallback(() => {
    if (!ydocARef.current) return;
    
    const snapshotData = Y.encodeStateAsUpdate(ydocARef.current);
    const newSnapshot: YjsSnapshot = {
      id: crypto.randomUUID(),
      data: snapshotData,
      timestamp: Date.now(),
      size: snapshotData.length,
    };
    
    setDocAState(prev => ({
      ...prev,
      snapshots: [...prev.snapshots, newSnapshot],
      updates: [], // Clear updates after snapshot
    }));
  }, []);

  // Create snapshot for Doc B
  const createSnapshotB = useCallback(() => {
    if (!ydocBRef.current) return;
    
    const snapshotData = Y.encodeStateAsUpdate(ydocBRef.current);
    const newSnapshot: YjsSnapshot = {
      id: crypto.randomUUID(),
      data: snapshotData,
      timestamp: Date.now(),
      size: snapshotData.length,
    };
    
    setDocBState(prev => ({
      ...prev,
      snapshots: [...prev.snapshots, newSnapshot],
      updates: [], // Clear updates after snapshot
    }));
  }, []);

  // Delete/Restore update from Doc A (soft delete - toggle isDeleted)
  const deleteUpdateA = useCallback((id: string) => {
    const updatedListA = docAState.updates.map(u => 
      u.id === id ? { ...u, isDeleted: !u.isDeleted } : u
    );
    const newTextA = rebuildDocA(updatedListA, docAState.snapshots);
    const updatesWithStaleA = markStaleUpdates(updatedListA, docAState.snapshots);
    
    setDocAState(prev => ({
      ...prev,
      text: newTextA,
      textSize: new TextEncoder().encode(newTextA).length,
      updates: updatesWithStaleA,
      selectedUpdateIds: new Set([...prev.selectedUpdateIds].filter(sid => sid !== id)),
    }));
    
    // If synced, also update Doc B
    if (isSynced) {
      const updatedListB = docBState.updates.map(u => 
        u.id === id ? { ...u, isDeleted: !u.isDeleted } : u
      );
      const newTextB = rebuildDocB(updatedListB, docBState.snapshots);
      const updatesWithStaleB = markStaleUpdates(updatedListB, docBState.snapshots);
      
      setDocBState(prev => ({
        ...prev,
        text: newTextB,
        textSize: new TextEncoder().encode(newTextB).length,
        updates: updatesWithStaleB,
        selectedUpdateIds: new Set([...prev.selectedUpdateIds].filter(sid => sid !== id)),
      }));
    }
  }, [docAState.updates, docAState.snapshots, docBState.updates, docBState.snapshots, isSynced, markStaleUpdates, rebuildDocA, rebuildDocB]);

  // Delete/Restore update from Doc B (soft delete - toggle isDeleted)
  const deleteUpdateB = useCallback((id: string) => {
    const updatedListB = docBState.updates.map(u => 
      u.id === id ? { ...u, isDeleted: !u.isDeleted } : u
    );
    const newTextB = rebuildDocB(updatedListB, docBState.snapshots);
    const updatesWithStaleB = markStaleUpdates(updatedListB, docBState.snapshots);
    
    setDocBState(prev => ({
      ...prev,
      text: newTextB,
      textSize: new TextEncoder().encode(newTextB).length,
      updates: updatesWithStaleB,
      selectedUpdateIds: new Set([...prev.selectedUpdateIds].filter(sid => sid !== id)),
    }));
    
    // If synced, also update Doc A
    if (isSynced) {
      const updatedListA = docAState.updates.map(u => 
        u.id === id ? { ...u, isDeleted: !u.isDeleted } : u
      );
      const newTextA = rebuildDocA(updatedListA, docAState.snapshots);
      const updatesWithStaleA = markStaleUpdates(updatedListA, docAState.snapshots);
      
      setDocAState(prev => ({
        ...prev,
        text: newTextA,
        textSize: new TextEncoder().encode(newTextA).length,
        updates: updatesWithStaleA,
        selectedUpdateIds: new Set([...prev.selectedUpdateIds].filter(sid => sid !== id)),
      }));
    }
  }, [docAState.updates, docAState.snapshots, docBState.updates, docBState.snapshots, isSynced, markStaleUpdates, rebuildDocA, rebuildDocB]);

  // Delete snapshot from Doc A
  const deleteSnapshotA = useCallback((id: string) => {
    setDocAState(prev => ({
      ...prev,
      snapshots: prev.snapshots.filter(s => s.id !== id),
    }));
  }, []);

  // Delete snapshot from Doc B
  const deleteSnapshotB = useCallback((id: string) => {
    setDocBState(prev => ({
      ...prev,
      snapshots: prev.snapshots.filter(s => s.id !== id),
    }));
  }, []);

  // Toggle update selection for Doc A
  const toggleUpdateSelectionA = useCallback((id: string) => {
    setDocAState(prev => {
      const updated = new Set(prev.selectedUpdateIds);
      if (updated.has(id)) {
        updated.delete(id);
      } else {
        updated.add(id);
      }
      return { ...prev, selectedUpdateIds: updated };
    });
  }, []);

  // Toggle update selection for Doc B
  const toggleUpdateSelectionB = useCallback((id: string) => {
    setDocBState(prev => {
      const updated = new Set(prev.selectedUpdateIds);
      if (updated.has(id)) {
        updated.delete(id);
      } else {
        updated.add(id);
      }
      return { ...prev, selectedUpdateIds: updated };
    });
  }, []);

  // Merge selected updates for Doc A
  const mergeSelectedUpdatesA = useCallback(() => {
    if (docAState.selectedUpdateIds.size < 2) return;
    
    const selectedUpdates = docAState.updates.filter(u => docAState.selectedUpdateIds.has(u.id));
    const selectedData = selectedUpdates.map(u => u.data);
    const mergedData = Y.mergeUpdates(selectedData);
    
    const mergedUpdate: YjsUpdate = {
      id: crypto.randomUUID(),
      data: mergedData,
      timestamp: Date.now(),
      size: mergedData.length,
      origin: 'A',
    };
    
    const firstSelectedIndex = docAState.updates.findIndex(u => docAState.selectedUpdateIds.has(u.id));
    const updatedA = docAState.updates.filter(u => !docAState.selectedUpdateIds.has(u.id));
    updatedA.splice(firstSelectedIndex, 0, mergedUpdate);
    
    // Rebuild document with merged updates
    const newTextA = rebuildDocA(updatedA, docAState.snapshots);
    const updatesWithStaleA = markStaleUpdates(updatedA, docAState.snapshots);
    
    setDocAState(prev => ({
      ...prev,
      text: newTextA,
      textSize: new TextEncoder().encode(newTextA).length,
      updates: updatesWithStaleA,
      selectedUpdateIds: new Set(),
    }));
    
    // If synced, use the same merged list for Doc B (since they share updates when synced)
    if (isSynced) {
      const newTextB = rebuildDocB(updatedA, docBState.snapshots);
      const updatesWithStaleB = markStaleUpdates(updatedA, docBState.snapshots);
      
      setDocBState(prev => ({
        ...prev,
        text: newTextB,
        textSize: new TextEncoder().encode(newTextB).length,
        updates: updatesWithStaleB,
        selectedUpdateIds: new Set(),
      }));
    }
  }, [docAState.updates, docAState.selectedUpdateIds, docAState.snapshots, docBState.snapshots, isSynced, rebuildDocA, rebuildDocB, markStaleUpdates]);

  // Merge selected updates for Doc B
  const mergeSelectedUpdatesB = useCallback(() => {
    if (docBState.selectedUpdateIds.size < 2) return;
    
    const selectedUpdates = docBState.updates.filter(u => docBState.selectedUpdateIds.has(u.id));
    const selectedData = selectedUpdates.map(u => u.data);
    const mergedData = Y.mergeUpdates(selectedData);
    
    const mergedUpdate: YjsUpdate = {
      id: crypto.randomUUID(),
      data: mergedData,
      timestamp: Date.now(),
      size: mergedData.length,
      origin: 'B',
    };
    
    const firstSelectedIndex = docBState.updates.findIndex(u => docBState.selectedUpdateIds.has(u.id));
    const updatedB = docBState.updates.filter(u => !docBState.selectedUpdateIds.has(u.id));
    updatedB.splice(firstSelectedIndex, 0, mergedUpdate);
    
    // Rebuild document with merged updates
    const newTextB = rebuildDocB(updatedB, docBState.snapshots);
    const updatesWithStaleB = markStaleUpdates(updatedB, docBState.snapshots);
    
    setDocBState(prev => ({
      ...prev,
      text: newTextB,
      textSize: new TextEncoder().encode(newTextB).length,
      updates: updatesWithStaleB,
      selectedUpdateIds: new Set(),
    }));
    
    // If synced, use the same merged list for Doc A (since they share updates when synced)
    if (isSynced) {
      const newTextA = rebuildDocA(updatedB, docAState.snapshots);
      const updatesWithStaleA = markStaleUpdates(updatedB, docAState.snapshots);
      
      setDocAState(prev => ({
        ...prev,
        text: newTextA,
        textSize: new TextEncoder().encode(newTextA).length,
        updates: updatesWithStaleA,
        selectedUpdateIds: new Set(),
      }));
    }
  }, [docAState.snapshots, docBState.updates, docBState.selectedUpdateIds, docBState.snapshots, isSynced, rebuildDocA, rebuildDocB, markStaleUpdates]);

  // Reorder updates for Doc A
  const reorderUpdatesA = useCallback((newOrder: YjsUpdate[]) => {
    // Rebuild document with new order
    const newTextA = rebuildDocA(newOrder, docAState.snapshots);
    const updatesWithStaleA = markStaleUpdates(newOrder, docAState.snapshots);
    
    setDocAState(prev => ({
      ...prev,
      text: newTextA,
      textSize: new TextEncoder().encode(newTextA).length,
      updates: updatesWithStaleA,
    }));
    
    // If synced, also apply the same reordering to Doc B
    if (isSynced) {
      const newTextB = rebuildDocB(newOrder, docBState.snapshots);
      const updatesWithStaleB = markStaleUpdates(newOrder, docBState.snapshots);
      
      setDocBState(prev => ({
        ...prev,
        text: newTextB,
        textSize: new TextEncoder().encode(newTextB).length,
        updates: updatesWithStaleB,
      }));
    }
  }, [docAState.snapshots, docBState.snapshots, isSynced, rebuildDocA, rebuildDocB, markStaleUpdates]);

  // Reorder updates for Doc B
  const reorderUpdatesB = useCallback((newOrder: YjsUpdate[]) => {
    // Rebuild document with new order
    const newTextB = rebuildDocB(newOrder, docBState.snapshots);
    const updatesWithStaleB = markStaleUpdates(newOrder, docBState.snapshots);
    
    setDocBState(prev => ({
      ...prev,
      text: newTextB,
      textSize: new TextEncoder().encode(newTextB).length,
      updates: updatesWithStaleB,
    }));
    
    // If synced, also apply the same reordering to Doc A
    if (isSynced) {
      const newTextA = rebuildDocA(newOrder, docAState.snapshots);
      const updatesWithStaleA = markStaleUpdates(newOrder, docAState.snapshots);
      
      setDocAState(prev => ({
        ...prev,
        text: newTextA,
        textSize: new TextEncoder().encode(newTextA).length,
        updates: updatesWithStaleA,
      }));
    }
  }, [docAState.snapshots, docBState.snapshots, isSynced, rebuildDocA, rebuildDocB, markStaleUpdates]);

  // Toggle sync state
  const toggleSync = useCallback(() => {
    setIsSynced(prev => {
      const newSynced = !prev;
      
      // If switching from desynced to synced, merge everything
      if (newSynced && ydocARef.current && ydocBRef.current && ytextARef.current && ytextBRef.current) {
        // Combine and sort update lists by timestamp
        const mergedUpdates = [
          ...docAState.updates,
          ...docBState.updates,
        ].sort((a, b) => a.timestamp - b.timestamp);
        
        // Remove duplicates by id
        const uniqueUpdates = Array.from(
          new Map(mergedUpdates.map(u => [u.id, u])).values()
        );
        
        // Set both to have the same merged list
        setDocAState(prev => ({
          ...prev,
          updates: uniqueUpdates,
        }));
        setDocBState(prev => ({
          ...prev,
          updates: uniqueUpdates,
        }));
        
        // Sync document content - apply all updates from both docs
        isApplyingUpdateA.current = true;
        isApplyingUpdateB.current = true;
        
        const stateVectorA = Y.encodeStateVector(ydocARef.current);
        const diffFromB = Y.encodeStateAsUpdate(ydocBRef.current, stateVectorA);
        Y.applyUpdate(ydocARef.current, diffFromB);
        
        const stateVectorB = Y.encodeStateVector(ydocBRef.current);
        const diffFromA = Y.encodeStateAsUpdate(ydocARef.current, stateVectorB);
        Y.applyUpdate(ydocBRef.current, diffFromA);
        
        // Update states
        const textA = ytextARef.current.toString();
        const textB = ytextBRef.current.toString();
        
        setDocAState(prev => ({
          ...prev,
          text: textA,
          textSize: new TextEncoder().encode(textA).length,
        }));
        setDocBState(prev => ({
          ...prev,
          text: textB,
          textSize: new TextEncoder().encode(textB).length,
        }));
        
        isApplyingUpdateA.current = false;
        isApplyingUpdateB.current = false;
      }
      
      return newSynced;
    });
  }, [docAState.updates, docBState.updates]);

  return {
    docA: docAState,
    docB: docBState,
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
  };
}

