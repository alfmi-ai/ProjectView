(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
    return;
  }
  root.ProjectViewTaskOrder = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  /**
   * Entries may wrap a task (`entry.task`) or a divider (`entry.divider`).
   * Dividers only exist in the grouped view and are ordered by the same
   * groupedOrder field as tasks.
   */
  function getEntryItem(entry) {
    if (!entry || typeof entry !== 'object') {
      return null;
    }
    return entry.divider || entry.task || null;
  }

  function getGroupedOrder(task) {
    const value = task && task.groupedOrder;
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  function isProjectDivider(task) {
    return Boolean(task && typeof task === 'object' && task.isDivider);
  }

  /**
   * Sort grouped-view task entries using their saved grouped order.
   *
   * Entries without a grouped order keep their original relative position and
   * are placed after the ordered entries. The sort is stable, so the default
   * project/task collection order is preserved until the user drags a task.
   */
  function sortGroupedEntries(entries) {
    if (!Array.isArray(entries)) {
      return [];
    }

    return entries
      .map((entry, position) => ({ entry, position }))
      .sort((a, b) => {
        const firstOrder = getGroupedOrder(getEntryItem(a.entry));
        const secondOrder = getGroupedOrder(getEntryItem(b.entry));

        if (firstOrder !== null && secondOrder !== null) {
          if (firstOrder !== secondOrder) {
            return firstOrder - secondOrder;
          }
        } else if (firstOrder !== null) {
          return -1;
        } else if (secondOrder !== null) {
          return 1;
        }

        return a.position - b.position;
      })
      .map(({ entry }) => entry);
  }

  /**
   * Move an entry so it is inserted before the target entry, matching the
   * existing within-project manual sort behaviour.
   */
  function moveEntry(entries, sourcePosition, targetPosition) {
    const next = Array.isArray(entries) ? entries.slice() : [];
    if (
      !Number.isInteger(sourcePosition) ||
      !Number.isInteger(targetPosition) ||
      sourcePosition < 0 ||
      targetPosition < 0 ||
      sourcePosition >= next.length ||
      targetPosition >= next.length ||
      sourcePosition === targetPosition
    ) {
      return next;
    }

    const [movedEntry] = next.splice(sourcePosition, 1);
    let insertionPosition = targetPosition;
    if (sourcePosition < targetPosition) {
      insertionPosition -= 1;
    }
    next.splice(insertionPosition, 0, movedEntry);
    return next;
  }

  /**
   * Persist the displayed grouped order on each task. Returns true when at
   * least one task order value changed.
   */
  function assignGroupedOrder(entries) {
    let changed = false;
    if (!Array.isArray(entries)) {
      return changed;
    }

    entries.forEach((entry, position) => {
      const task = getEntryItem(entry);
      if (!task || typeof task !== 'object') {
        return;
      }
      if (task.groupedOrder !== position) {
        task.groupedOrder = position;
        changed = true;
      }
    });

    return changed;
  }

  /**
   * Reorder a project's task list so its tasks follow the same relative order
   * as the grouped view. Project dividers are not part of the grouped view, so
   * they keep their existing positions and only tasks move around them.
   *
   * Returns true when the task list order changed.
   */
  function sortProjectTasksByGroupedOrder(tasks) {
    if (!Array.isArray(tasks)) {
      return false;
    }

    const taskPositions = [];
    const taskEntries = [];
    tasks.forEach((task, position) => {
      if (!task || typeof task !== 'object' || isProjectDivider(task)) {
        return;
      }
      taskPositions.push(position);
      taskEntries.push({ task, position });
    });

    if (taskEntries.length < 2) {
      return false;
    }

    const sortedTasks = sortGroupedEntries(taskEntries).map((entry) => entry.task);

    let changed = false;
    taskPositions.forEach((position, index) => {
      if (tasks[position] !== sortedTasks[index]) {
        tasks[position] = sortedTasks[index];
        changed = true;
      }
    });

    return changed;
  }

  /**
   * Apply a project's task order to the grouped order. The project keeps the
   * same slots in the grouped list, so reordering one project never moves its
   * tasks to another project or past unrelated grouped entries. The moved
   * project's tasks fill its slots in their new order.
   *
   * Returns true when at least one grouped order value changed.
   */
  function applyProjectTaskOrderToGrouped(entries, projectIndex, orderedTasks) {
    if (!Array.isArray(entries) || !Array.isArray(orderedTasks)) {
      return false;
    }

    const projectPositions = [];
    entries.forEach((entry, position) => {
      if (
        entry &&
        entry.task &&
        !isProjectDivider(entry.task) &&
        entry.projectIndex === projectIndex
      ) {
        projectPositions.push(position);
      }
    });

    if (projectPositions.length !== orderedTasks.length) {
      return false;
    }

    const reorderedEntries = entries.slice();
    projectPositions.forEach((position, taskIndex) => {
      reorderedEntries[position] = {
        ...reorderedEntries[position],
        task: orderedTasks[taskIndex],
      };
    });

    return assignGroupedOrder(reorderedEntries);
  }

  return {
    applyProjectTaskOrderToGrouped,
    assignGroupedOrder,
    getEntryItem,
    getGroupedOrder,
    moveEntry,
    sortGroupedEntries,
    sortProjectTasksByGroupedOrder,
  };
});
