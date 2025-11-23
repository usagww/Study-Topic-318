// src/components/DatasetManager.js
import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import TreeNode from './TreeNode';
import '../styles/App.css';

// API functions
const api = {
  getGroups: async () => {
    const response = await fetch('http://localhost:5000/api/groups');
    return await response.json();
  },
  saveGroups: async (groupsData) => {
    const rows = [];
    
    Object.entries(groupsData.groups).forEach(([groupName, items]) => {
      // If group has datasets, add each dataset with the group name
      if (items && items.length > 0) {
        items.forEach(item => {
          rows.push({ groupName, item });
        });
      } else {
        // If group is empty, add just the group name with empty dataset
        rows.push({ groupName, item: '' });
      }
    });
    
    groupsData.available.forEach(dataset => {
      rows.push({ groupName: '', item: dataset });
    });
    
    const response = await fetch('http://localhost:5000/api/groups/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ groups: rows })
    });
    return await response.json();
  }
};

const DatasetManager = () => {
  const [treeData, setTreeData] = useState({ groups: [] });
  const [availableDatasets, setAvailableDatasets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDataset, setSelectedDataset] = useState(null);
  const [error, setError] = useState(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [showAddGroup, setShowAddGroup] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');
  const [autoReloadEnabled, setAutoReloadEnabled] = useState(false);

  const [selectedItems, setSelectedItems] = useState(new Set());
  const [lastSelectedId, setLastSelectedId] = useState(null);
  const [selectionSource, setSelectionSource] = useState(null); // 'available' or 'groups'

  const processExcelData = (excelData) => {
    const rootGroups = [];
    const availableDatasets = [];
    let currentTopic1 = null;
    let currentTopic2 = null;
    let currentTopic3 = null;

    excelData.forEach((row, index) => {
      if (index === 0) return; // Skip header
      
      const topic1 = row[0] ? String(row[0]).trim() : '';
      const topic2 = row[1] ? String(row[1]).trim() : '';
      const topic3 = row[2] ? String(row[2]).trim() : '';
      const dataset = row[3] ? String(row[3]).trim() : '';

      // Update current topics (carry-forward logic)
      if (topic1 !== '') currentTopic1 = topic1;
      if (topic2 !== '') currentTopic2 = topic2;
      if (topic3 !== '') currentTopic3 = topic3;

      // Skip if no dataset name
      if (!dataset) return;

      // Case 1: Complete hierarchy (Topic1 + Topic2 + Topic3 + Dataset)
      if (currentTopic1 && currentTopic2 && currentTopic3) {
        addDatasetToTopic3(rootGroups, currentTopic1, currentTopic2, currentTopic3, dataset);
      }
      // Case 2: Topic1 + Topic2 + Dataset (no Topic3)
      else if (currentTopic1 && currentTopic2) {
        addDatasetToTopic2(rootGroups, currentTopic1, currentTopic2, dataset);
      }
      // Case 3: Topic1 + Dataset (no Topic2 or Topic3)
      else if (currentTopic1) {
        addDatasetToTopic1(rootGroups, currentTopic1, dataset);
      }
      // Case 4: Dataset only (no topics)
      else {
        const datasetNode = {
          id: `available-${Date.now()}-${index}`,
          name: dataset,
          type: 'dataset',
          size: ''
        };
        if (!availableDatasets.some(d => d.name === dataset)) {
          availableDatasets.push(datasetNode);
        }
      }
    });

    return { groups: rootGroups, availableDatasets };
  };

  // Helper function - Dataset goes under Topic3
  const addDatasetToTopic3 = (rootGroups, topic1, topic2, topic3, dataset) => {
    // Find or create Topic 1
    let topic1Group = rootGroups.find(g => g.name === topic1);
    if (!topic1Group) {
      topic1Group = {
        id: `topic1-${topic1}`,
        name: topic1,
        type: 'group',
        children: []
      };
      rootGroups.push(topic1Group);
    }

    // Find or create Topic 2 under Topic 1
    let topic2Group = topic1Group.children.find(g => g.name === topic2);
    if (!topic2Group) {
      topic2Group = {
        id: `topic2-${topic1}-${topic2}`,
        name: topic2,
        type: 'group', 
        children: []
      };
      topic1Group.children.push(topic2Group);
    }

    // Find or create Topic 3 under Topic 2
    let topic3Group = topic2Group.children.find(g => g.name === topic3);
    if (!topic3Group) {
      topic3Group = {
        id: `topic3-${topic1}-${topic2}-${topic3}`,
        name: topic3,
        type: 'group',
        children: []
      };
      topic2Group.children.push(topic3Group);
    }

    // Add dataset to Topic 3
    if (!topic3Group.children.some(d => d.name === dataset)) {
      const datasetNode = {
        id: `dataset-${topic1}-${topic2}-${topic3}-${dataset}`,
        name: dataset,
        type: 'dataset',
        size: ''
      };
      topic3Group.children.push(datasetNode);
    }
  };

  // Helper function - Dataset goes under Topic2 (when no Topic3)
  const addDatasetToTopic2 = (rootGroups, topic1, topic2, dataset) => {
    // Find or create Topic 1
    let topic1Group = rootGroups.find(g => g.name === topic1);
    if (!topic1Group) {
      topic1Group = {
        id: `topic1-${topic1}`,
        name: topic1,
        type: 'group',
        children: []
      };
      rootGroups.push(topic1Group);
    }

    // Find or create Topic 2 under Topic 1
    let topic2Group = topic1Group.children.find(g => g.name === topic2);
    if (!topic2Group) {
      topic2Group = {
        id: `topic2-${topic1}-${topic2}`,
        name: topic2,
        type: 'group', 
        children: []
      };
      topic1Group.children.push(topic2Group);
    }

    // Add dataset to Topic 2
    if (!topic2Group.children.some(d => d.name === dataset)) {
      const datasetNode = {
        id: `dataset-${topic1}-${topic2}-${dataset}`,
        name: dataset,
        type: 'dataset',
        size: ''
      };
      topic2Group.children.push(datasetNode);
    }
  };

  // Helper function - Dataset goes under Topic1 (when no Topic2 or Topic3)
  const addDatasetToTopic1 = (rootGroups, topic1, dataset) => {
    // Find or create Topic 1
    let topic1Group = rootGroups.find(g => g.name === topic1);
    if (!topic1Group) {
      topic1Group = {
        id: `topic1-${topic1}`,
        name: topic1,
        type: 'group',
        children: []
      };
      rootGroups.push(topic1Group);
    }

    // Add dataset to Topic 1
    if (!topic1Group.children.some(d => d.name === dataset)) {
      const datasetNode = {
        id: `dataset-${topic1}-${dataset}`,
        name: dataset,
        type: 'dataset',
        size: ''
      };
      topic1Group.children.push(datasetNode);
    }
  };

  const loadDatasetGroups = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Updated path and filename
      const response = await fetch('/data/Study topics 318.xlsx');
      if (!response.ok) {
        throw new Error(`Excel file not found: HTTP ${response.status}`);
      }
      
      const arrayBuffer = await response.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const worksheet = workbook.Sheets['mapped topic']; // Updated sheet name
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

      const { groups, availableDatasets } = processExcelData(jsonData);
      
      setTreeData({ groups });
      setAvailableDatasets(availableDatasets);
      
    } catch (err) {
      console.error('Error loading Excel file:', err);
      setError(`Failed to load dataset groups: ${err.message}`);
      setTreeData({ groups: [] });
      setAvailableDatasets([]);
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setSelectedItems(new Set());
    setAutoReloadEnabled(false);
    await loadDatasetGroups();
  };

  const getDemoData = () => {
    return [
      {
        id: 'testing',
        name: 'Testing',
        type: 'group',
        children: [
          { id: 'test1', name: 'Test Dataset 1', type: 'dataset', size: '42.1 MB' },
          { id: 'test2', name: 'Test Dataset 2', type: 'dataset', size: '42.1 MB' }
        ]
      },
      {
        id: 'production', 
        name: 'Production',
        type: 'group',
        children: [
          { id: 'prod1', name: 'Sales Data Q4', type: 'dataset', size: '42.1 MB' }
        ]
      }
    ];
  };

  const handleAddGroup = () => {
    if (newGroupName.trim() === '') {
      alert('Please enter a group name');
      return;
    }

    const newGroup = {
      id: `group-${Date.now()}`,
      name: newGroupName.trim(),
      type: 'group',
      children: []
    };

    setTreeData(prev => ({
      groups: [...prev.groups, newGroup]
    }));

    setNewGroupName('');
    setShowAddGroup(false);
    setSelectedItems(new Set());
  };

  const convertTreeToApiFormat = () => {
    const groupsData = {};
    
    // Add groups from left panel - include ALL groups even empty ones
    treeData.groups.forEach(group => {
      // Always include the group, even if it has no datasets
      groupsData[group.name] = group.children.map(dataset => dataset.name);
      // For empty groups, this will be an empty array []
    });
    
    // Available datasets are kept separate with empty group names
    const availableData = availableDatasets.map(dataset => dataset.name);

    return {
      groups: groupsData,
      available: availableData
    };
  };

  // SIMPLE DELETE FUNCTION THAT WORKS
  const handleDeleteGroup = (groupId) => {
    if (window.confirm('Are you sure you want to delete this topic? All datasets in this topic will become available for assignment.')) {
      // Find the group to delete
      const groupToDelete = treeData.groups.find(group => group.id === groupId);
      if (!groupToDelete) return;

      // Remove group from tree data
      const updatedGroups = treeData.groups.filter(group => group.id !== groupId);
      
      // Move datasets to available
      const movedDatasets = groupToDelete.children.map(dataset => ({
        ...dataset,
        id: `available-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      }));

      // Update state
      setTreeData({ groups: updatedGroups });
      setAvailableDatasets(prev => [...prev, ...movedDatasets]);
      
      // Show success message
      alert('Topic deleted successfully. Click "Save" to persist changes to Excel file.');
    }
  };

  const handleDatasetClick = (dataset) => {
    setSelectedDataset(dataset);
  };

  const handleSave = async () => {
    try {
      setSelectedItems(new Set());
      setSaveStatus('saving');
      
      const saveData = convertTreeToApiFormat();
      const result = await api.saveGroups(saveData);
      
      if (result.success) {
        setSaveStatus('success');
        setTimeout(() => setSaveStatus('idle'), 3000);
      } else {
        throw new Error(result.error || 'Save failed');
      }
      
    } catch (error) {
      console.error('Save error:', error);
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 3000);
    }
  };

  // Handler for group dataset clicks (for multi-selection)
  const handleGroupDatasetClick = (e, dataset) => {
    e.stopPropagation();
    setSelectionSource('groups'); // Track selection source
    
    if (e.shiftKey && lastSelectedId) {
      // Shift+click - select range across all groups
      const allGroupDatasets = treeData.groups.flatMap(group => group.children);
      const allIds = allGroupDatasets.map(item => item.id);
      const lastIndex = allIds.findIndex(id => id === lastSelectedId);
      const currentIndex = allIds.findIndex(id => id === dataset.id);
      
      if (lastIndex !== -1 && currentIndex !== -1) {
        const start = Math.min(lastIndex, currentIndex);
        const end = Math.max(lastIndex, currentIndex);
        const rangeIds = allIds.slice(start, end + 1);
        setSelectedItems(new Set(rangeIds));
      }
    } else {
      // Regular click
      if (e.ctrlKey || e.metaKey) {
        // Ctrl+click - toggle selection
        setSelectedItems(prev => {
          const newSelection = new Set(prev);
          if (newSelection.has(dataset.id)) {
            newSelection.delete(dataset.id);
          } else {
            newSelection.add(dataset.id);
          }
          return newSelection;
        });
      } else {
        // Single click - select only this item
        setSelectedItems(new Set([dataset.id]));
      }
      setLastSelectedId(dataset.id);
    }
    
    setSelectedDataset(dataset);
  };

  const handleAvailableItemClick = (e, dataset) => {
    e.stopPropagation();
    setSelectionSource('available'); // Track selection source
    
    if (e.shiftKey && lastSelectedId) {
      // Shift+click - select range
      const availableIds = availableDatasets.map(item => item.id);
      const lastIndex = availableIds.findIndex(id => id === lastSelectedId);
      const currentIndex = availableIds.findIndex(id => id === dataset.id);
      
      if (lastIndex !== -1 && currentIndex !== -1) {
        const start = Math.min(lastIndex, currentIndex);
        const end = Math.max(lastIndex, currentIndex);
        const rangeIds = availableIds.slice(start, end + 1);
        setSelectedItems(new Set(rangeIds));
      }
    } else {
      // Regular click - single selection or toggle
      if (e.ctrlKey || e.metaKey) {
        // Ctrl+click - toggle selection
        setSelectedItems(prev => {
          const newSelection = new Set(prev);
          if (newSelection.has(dataset.id)) {
            newSelection.delete(dataset.id);
          } else {
            newSelection.add(dataset.id);
          }
          return newSelection;
        });
      } else {
        // Single click - select only this item
        setSelectedItems(new Set([dataset.id]));
      }
      setLastSelectedId(dataset.id);
    }
    
    setSelectedDataset(dataset);
  };

  // Function to reload ALL datasets from Excel Column B
  const handleReloadDatasets = async () => {
    try {
      setLoading(true);
      setSelectedItems(new Set());
      
      // Load from Excel file
      const response = await fetch('/default_dataset_group.xlsx');
      if (!response.ok) {
        throw new Error(`Default Excel file not found: HTTP ${response.status}`);
      }
      
      const arrayBuffer = await response.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

      // Extract ALL datasets from Column B
      const allDatasetsFromExcel = [];
      const seenDatasets = new Set();
      
      jsonData.forEach((row, index) => {
        if (!row || row.length < 2) return;
        
        // Skip header row
        if (index === 0) {
          const firstCell = row[0] ? String(row[0]).trim() : '';
          if (firstCell.toLowerCase().includes('group') || firstCell.includes('分组')) {
            return;
          }
        }

        const datasetName = row[1] ? String(row[1]).trim() : '';

        // Take ALL datasets from Column B
        if (datasetName && datasetName !== '' && !seenDatasets.has(datasetName)) {
          seenDatasets.add(datasetName);
          
          const dataset = {
            id: `available-${Date.now()}-${index}`,
            name: datasetName,
            type: 'dataset',
            size: ''
          };

          allDatasetsFromExcel.push(dataset);
        }
      });

      // Update available datasets
      setAvailableDatasets(allDatasetsFromExcel);
      
    } catch (err) {
      console.error('Error reloading datasets:', err);
      alert(`Failed to reload datasets: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Toggle auto-reload feature - FIXED LOGIC
  const handleToggleAutoReload = () => {
    const newState = !autoReloadEnabled;
    setAutoReloadEnabled(newState);
    
    if (newState) {
      // If turning ON, reload datasets to show them
      handleReloadDatasets();
    } else {
      // If turning OFF, clear datasets to hide them
      setAvailableDatasets([]);
    }
  };

  useEffect(() => {
    loadDatasetGroups();
  }, []);

  const handleDragStart = (e, node) => {
    if (node.type === 'dataset') {
      // Determine if this is from groups or available
      const isFromGroups = treeData.groups.some(group => 
        group.children.some(child => child.id === node.id)
      );
      
      // Check if multi-selection is active and includes this item
      if (selectedItems.size > 1 && selectedItems.has(node.id)) {
        // Multi-drag - get all selected items from the same source
        const allDatasets = isFromGroups 
          ? treeData.groups.flatMap(group => group.children)
          : availableDatasets;
        
        const selectedDatasets = allDatasets.filter(item => selectedItems.has(item.id));
        
        e.dataTransfer.setData('application/json', JSON.stringify({
          type: 'multiple',
          items: selectedDatasets,
          source: isFromGroups ? 'groups' : 'available'
        }));
        console.log(`Dragging ${selectedDatasets.length} items from ${isFromGroups ? 'groups' : 'available'}`);
      } else {
        // Single drag
        e.dataTransfer.setData('application/json', JSON.stringify({
          id: node.id,
          type: node.type, 
          name: node.name,
          size: node.size,
          source: isFromGroups ? 'groups' : 'available'
        }));
        console.log(`Dragging single item from ${isFromGroups ? 'groups' : 'available'}`);
      }
    }
  };

  const handleLeftPanelDrop = (e, targetNode) => {
    e.preventDefault();
    console.log('🎯 DROP - Target group:', targetNode.name);
    
    try {
      const draggedData = JSON.parse(e.dataTransfer.getData('application/json'));
      console.log('🎯 Dragged data received:', draggedData);
      
      if (draggedData.type === 'multiple' && targetNode.type === 'group') {
        console.log('🎯 Processing MULTIPLE items drop');
        
        const updatedGroups = JSON.parse(JSON.stringify(treeData.groups));
        const targetGroup = findGroupById(updatedGroups, targetNode.id);
        
        if (targetGroup) {
          if (draggedData.source === 'available') {
            // Multiple items from available to group
            const conflictingDatasets = draggedData.items.filter(dataset => 
              isDatasetAlreadyAssigned(dataset.name)
            );
            
            if (conflictingDatasets.length > 0) {
              alert(`The following datasets are already assigned to other groups: ${conflictingDatasets.map(d => d.name).join(', ')}`);
              return;
            }
            
            // FIXED: Remove from available datasets and add to group
            const updatedAvailable = availableDatasets.filter(item => 
              !draggedData.items.some(dragged => dragged.id === item.id)
            );

            console.log('🎯 Original available datasets:', availableDatasets.map(d => d.name));
            console.log('🎯 Updated available datasets:', updatedAvailable.map(d => d.name));
            console.log('🎯 Items being moved:', draggedData.items.map(d => d.name));

            draggedData.items.forEach(dataset => {
              console.log('🎯 Moving dataset to group:', dataset.name);
              targetGroup.children.push({
                ...dataset,
                id: `dataset-${targetGroup.id}-${Date.now()}-${Math.random()}`
              });
            });

            // Update both states at once
            console.log('🎯 Before update - available count:', availableDatasets.length);
            console.log('🎯 After update - available count:', updatedAvailable.length);
            setAvailableDatasets(updatedAvailable);
            setTreeData({ groups: updatedGroups });
            setSelectedItems(new Set()); // Clear selection after drop
            console.log('🎯 State updated - should see changes now');
            
          } else {
              // Multiple items from groups to group (group-to-group transfer)
              draggedData.items.forEach(dataset => {
                // Remove from original group
                removeDatasetFromGroup(updatedGroups, dataset.id);
                // Add to target group
                targetGroup.children.push({
                  ...dataset,
                  id: `dataset-${targetGroup.id}-${Date.now()}-${Math.random()}`
                });
              });
              
              // Only update tree data (no available datasets changes for group-to-group)
              setTreeData({ groups: updatedGroups });
              setSelectedItems(new Set()); // Clear selection after drop
          }
        }
      } else {
        // Single item drop logic
        console.log('🎯 Processing SINGLE item drop');
        if (targetNode.type === 'group' && draggedData.type === 'dataset') {
          const isFromAvailable = draggedData.source === 'available';
          
          if (isFromAvailable) {
            const updatedGroups = JSON.parse(JSON.stringify(treeData.groups));
            const targetGroup = findGroupById(updatedGroups, targetNode.id);
            
            if (targetGroup) {
              if (isDatasetAlreadyAssigned(draggedData.name)) {
                alert(`"${draggedData.name}" is already assigned to another group. Please remove it from the existing group first.`);
                return;
              }
              
              const updatedAvailable = availableDatasets.filter(item => item.id !== draggedData.id);
              setAvailableDatasets(updatedAvailable);
              
              targetGroup.children.push({
                ...draggedData
              });
              
              setTreeData({ groups: updatedGroups });
            }
          } else {
            // Single item from group to group
            const updatedGroups = JSON.parse(JSON.stringify(treeData.groups));
            const targetGroup = findGroupById(updatedGroups, targetNode.id);
            
            if (targetGroup) {
              removeDatasetFromGroup(updatedGroups, draggedData.id);
              targetGroup.children.push({
                ...draggedData,
              });
              setTreeData({ groups: updatedGroups });
            }
          }
        }
      }
    } catch (error) {
      console.error('🎯 Drop error:', error);
    }
  };

  // New function to handle loading default topic template - WITH WORKING AUTO-SAVE
  const handleLoadDefaultTopic = async () => {
    if (!window.confirm('This will PERMANENTLY replace your dataset_group.xlsx file with the default template. This action cannot be undone. Continue?')) {
      return;
    }

    try {
      setLoading(true);
      setSelectedItems(new Set());
      
      // Load the default template Excel file
      const response = await fetch('/default_dataset_group.xlsx');
      if (!response.ok) {
        throw new Error(`Default template file not found: HTTP ${response.status}`);
      }
      
      const arrayBuffer = await response.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

      // Process the default template data using your existing function
      const { groups, availableDatasets: available } = processExcelData(jsonData);
      
      // Update the UI with the default template data
      setTreeData({ groups });
      setAvailableDatasets(available);
      
      // ✅ AUTO-SAVE: Use the working manual save approach
      // Small delay to ensure React state is updated
      setTimeout(() => {
        // Simulate clicking the working Save button
        const saveButton = document.querySelector('.save-button');
        if (saveButton) {
          saveButton.click();
          alert('✅ Default topic template loaded and saved successfully to dataset_group.xlsx!');
        } else {
          alert('✅ Default template loaded! Please click the "Save" button to make it permanent.');
        }
      }, 100);
      
    } catch (err) {
      console.error('Error loading default topic:', err);
      alert(`Failed to load default topic: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleRightPanelDrop = (e) => {
    e.preventDefault();
    console.log('Right panel drop occurred');
    
    try {
      const draggedData = JSON.parse(e.dataTransfer.getData('application/json'));
      console.log('Right panel dragged data:', draggedData);
      
      if (draggedData.type === 'multiple') {
        console.log('Processing multiple items to available');
        
        if (draggedData.source === 'groups') {
          // Multiple items from groups to available
          const updatedGroups = JSON.parse(JSON.stringify(treeData.groups));
          
          draggedData.items.forEach(dataset => {
            removeDatasetFromGroup(updatedGroups, dataset.id);
            const newAvailableItem = {
              ...dataset,
              id: `available-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
            };
            console.log('🎯 Moving dataset to group:', dataset.name);
            setAvailableDatasets(prev => [...prev, newAvailableItem]);
          });
          
          console.log('🎯 Updated groups:', updatedGroups);
          setTreeData({ groups: updatedGroups });
        } else {
          // Multiple items from available to available (shouldn't normally happen)
          console.log('Multiple items from available to available - unusual case');
        }
        
        setSelectedItems(new Set()); // Clear selection after drop
        console.log('🎯 State updated - should see changes now');
      } else {
        // Single item drop
        console.log('Processing single item to available');
        if (draggedData.type === 'dataset' && draggedData.source === 'groups') {
          const updatedGroups = JSON.parse(JSON.stringify(treeData.groups));
          removeDatasetFromGroup(updatedGroups, draggedData.id);
          
          const newAvailableItem = {
            ...draggedData,
          };
          
          setAvailableDatasets(prev => [...prev, newAvailableItem]);
          setTreeData({ groups: updatedGroups });
        }
      }
    } catch (error) {
      console.error('Right panel drop error:', error);
    }
  };

  const handleAvailableItemDragStart = (e, dataset) => {
    // If this item is part of a multi-selection, drag all selected items
    if (selectedItems.size > 1 && selectedItems.has(dataset.id)) {
      const selectedDatasets = availableDatasets.filter(item => 
        selectedItems.has(item.id)
      );
      e.dataTransfer.setData('application/json', JSON.stringify({
        type: 'multiple',
        items: selectedDatasets,
        source: 'available'
      }));
      console.log('🚀 Dragging MULTIPLE items from AVAILABLE:', selectedDatasets.map(d => d.name));
    } else {
      // Single item drag
      e.dataTransfer.setData('application/json', JSON.stringify({
        ...dataset,
        source: 'available'
      }));
      console.log('🚀 Dragging SINGLE item from AVAILABLE:', dataset.name);
    }
  };

  // Check if dataset is already in any group
  const isDatasetAlreadyAssigned = (datasetName) => {
    for (let group of treeData.groups) {
      if (group.children.some(dataset => dataset.name === datasetName)) {
        return true;
      }
    }
    return false;
  };

  // Add this function with your other helper functions (look for isDatasetAlreadyAssigned and findGroupById)
  const removeDatasetFromGroup = (groups, datasetId) => {
    for (let group of groups) {
      const datasetIndex = group.children.findIndex(child => child.id === datasetId);
      if (datasetIndex > -1) {
        group.children.splice(datasetIndex, 1);
        return true;
      }
    }
    return false;
  };

  // ✅ ADD THIS FUNCTION:
  const findGroupById = (groups, groupId) => {
    return groups.find(group => group.id === groupId);
  };

  if (loading) {
    return (
      <div className="dataset-manager">
        <div className="loading">Loading dataset groups from Excel...</div>
      </div>
    );
  }

  return (
    <div className="dataset-manager">
      <div className="left-panel">
        <div className="panel-header">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
            <div>
              <h3>Dataset Topics</h3>
              <p>Drag dataset to the right panel to unassign</p>
            </div>
            <div className="button-group">
              <button className="add-button" onClick={handleRefresh}>
                ↻ Refresh
              </button>
              <button className="add-button" onClick={() => setShowAddGroup(!showAddGroup)}>
                + New Topic
              </button>
              <button className="save-button" onClick={handleSave}>
                {saveStatus === 'saving' ? 'Saving...' : '💾 Save'}
              </button>
            </div>
          </div>  
        </div>

        {saveStatus === 'success' && (
          <div className="save-status success">
            ✅ Changes saved successfully!
          </div>
        )}
        
        {saveStatus === 'error' && (
          <div className="save-status error">
            ❌ Failed to save changes.
          </div>
        )}
        
        {showAddGroup && (
          <div className="add-group-form">
            <input
              type="text"
              placeholder="Enter topic name"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleAddGroup()}
              className="group-input"
              autoFocus
            />
            <div className="form-buttons">
              <button onClick={handleAddGroup} className="confirm-button">
                Add
              </button>
              <button onClick={() => setShowAddGroup(false)} className="cancel-button">
                Cancel
              </button>
            </div>
          </div>
        )}
        
        {error && (
          <div className="error-message">
            ⚠️ {error}
          </div>
        )}
        
        <div className="tree-view">
          {treeData.groups.length === 0 ? (
            <div className="no-data">No topics found. Create a new topic!</div>
          ) : (
            treeData.groups.map(group => (
              <div 
                key={group.id} 
                className="group-drop-zone"
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                }}
                onDrop={(e) => handleLeftPanelDrop(e, group)}
              >
                <div className="group-header">
                 <TreeNode 
                    node={group} 
                    onDragStart={handleDragStart}
                    onDatasetClick={handleDatasetClick}
                    onGroupDatasetClick={handleGroupDatasetClick}
                    selectedItems={selectedItems} 
                  />
                  <button 
                    className="delete-group-btn"
                    onClick={() => handleDeleteGroup(group.id)}
                    title="Delete topic"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      
      <div 
        className="right-panel"
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
        }}
        onDrop={handleRightPanelDrop}
      >
      <div className="panel-header">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
            <div>
              <h3>Available Datasets</h3>
              <p>Drag datasets to topics on the left</p>
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button 
                className={`reload-datasets-button ${autoReloadEnabled ? 'active' : ''}`}
                onClick={handleToggleAutoReload}
                title={autoReloadEnabled ? "Auto-reload enabled" : "Auto-reload disabled"}
              >
                {autoReloadEnabled ? '⚪ Auto-Reload On' : '⚪ Auto-Reload Off'}
              </button>
              <button 
                className="default-topic-button"
                onClick={handleLoadDefaultTopic}
                title="Load default topic template"
              >
                📋 Default Topic
              </button>
            </div>
          </div>
        </div>
        
        <div className="available-datasets">
          {availableDatasets.length === 0 ? (
            <div className="no-data">
              All datasets are currently assigned to topics.
            </div>
          ) : (
            <div>
              <div style={{ padding: '8px 16px', fontSize: '12px', color: '#6e7781' }}>
                {availableDatasets.length} datasets available for assignment
              </div>
            {availableDatasets.map(dataset => (
              <div 
                key={dataset.id}
                className={`available-item ${selectedItems.has(dataset.id) ? 'selected' : ''}`}
                draggable="true"
                onDragStart={(e) => {
                  console.log('🖱️ Basic drag start fired');
                  handleAvailableItemDragStart(e, dataset);
                }}
                onClick={(e) => handleAvailableItemClick(e, dataset)}
              >
                <span className="item-icon">📊</span>
                <span className="item-name">{dataset.name}</span>
                <span className="item-size">{dataset.size}</span>
              </div>
            ))}
            </div>
          )}
        </div>

        <div className="details-section">
          <div className="panel-header">
            <h3>Dataset Details</h3>
          </div>
          
          <div className="details-content">
            {selectedDataset ? (
              <div className="dataset-details">
                <h4>{selectedDataset.name}</h4>
                <div className="detail-item">
                  <label>Type:</label>
                  <span>Dataset</span>
                </div>
                <div className="detail-item">
                  <label>Size:</label>
                  <span>{selectedDataset.size}</span>
                </div>
                <div className="detail-item">
                  <label>Status:</label>
                  <span>Available</span>
                </div>
              </div>
            ) : (
              <div className="no-selection">
                <div className="placeholder-icon">📊</div>
                <p>Select a dataset to view details</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DatasetManager;