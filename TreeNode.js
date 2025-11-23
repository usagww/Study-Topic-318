import React from 'react';

const TreeNode = ({ node, onDragStart, onDatasetClick, onGroupDatasetClick, selectedItems }) => {
  const handleDatasetClick = (e, dataset) => {
    if (onGroupDatasetClick) {
      onGroupDatasetClick(e, dataset);
    } else if (onDatasetClick) {
      onDatasetClick(dataset);
    }
  };

  const handleNodeClick = (e, node) => {
    if (node.type === 'dataset') {
      handleDatasetClick(e, node);
    }
  };

  return (
    <div className="tree-node">
      <div 
        className={`node-content ${node.type === 'group' ? 'group-header' : ''} ${selectedItems && selectedItems.has(node.id) ? 'selected' : ''}`}
        onClick={(e) => handleNodeClick(e, node)}
      >
        <span className="node-icon">
          {node.type === 'group' ? '📁' : '📊'}
        </span>
        <span className="node-name">{node.name}</span>
        {node.size && <span className="node-size">{node.size}</span>}
      </div>
      
      {node.children && node.children.length > 0 && (
        <div className="node-children">
          {node.children.map(child => (
            <TreeNode
              key={child.id}
              node={child}
              onDragStart={onDragStart}
              onDatasetClick={onDatasetClick}
              onGroupDatasetClick={onGroupDatasetClick}
              selectedItems={selectedItems}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default TreeNode;