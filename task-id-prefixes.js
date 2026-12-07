(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
    return;
  }
  root.ProjectViewTaskIds = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MAX_PREFIX_LENGTH = 8;
  const TASK_ID_PATTERN = /^([A-Za-z][A-Za-z0-9]*)-(\d+)$/;

  function normalizePrefix(value) {
    if (typeof value !== 'string') {
      return '';
    }

    const normalized = value
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');

    if (!normalized) {
      return '';
    }

    const withLetterStart = /^[A-Z]/.test(normalized) ? normalized : `P${normalized}`;
    return withLetterStart.slice(0, MAX_PREFIX_LENGTH);
  }

  function tokenize(value) {
    return (String(value || '').match(/[A-Za-z0-9]+/g) || []).map((token) =>
      token.toUpperCase(),
    );
  }

  function compact(value) {
    return tokenize(value).join('');
  }

  function parseTaskId(value) {
    const match = TASK_ID_PATTERN.exec(String(value || '').trim());
    if (!match) {
      return null;
    }
    return {
      prefix: match[1].toUpperCase(),
      number: Number(match[2]),
    };
  }

  function formatTaskId(prefix, number) {
    return `${normalizePrefix(prefix) || 'TS'}-${String(number).padStart(2, '0')}`;
  }

  function getDisplayedTaskId(taskId, hidePrefix) {
    const value = typeof taskId === 'string' ? taskId : '';
    if (!value) {
      return '';
    }
    const visibleId = hidePrefix
      ? value.replace(/^[A-Za-z][A-Za-z0-9]*-/, '')
      : value;
    return `#${visibleId}`;
  }

  function extractExistingPrefix(project) {
    if (!project || !Array.isArray(project.tasks)) {
      return '';
    }

    const counts = new Map();
    let firstPrefix = '';
    project.tasks.forEach((task) => {
      if (task && task.isDivider) {
        return;
      }
      const parsed = parseTaskId(task && task.id);
      if (!parsed) {
        return;
      }
      if (!firstPrefix) {
        firstPrefix = parsed.prefix;
      }
      counts.set(parsed.prefix, (counts.get(parsed.prefix) || 0) + 1);
    });

    let bestPrefix = firstPrefix;
    let bestCount = 0;
    counts.forEach((count, prefix) => {
      if (count > bestCount) {
        bestPrefix = prefix;
        bestCount = count;
      }
    });
    return bestPrefix;
  }

  function addCandidate(candidates, value) {
    const prefix = normalizePrefix(value);
    if (prefix && !candidates.includes(prefix)) {
      candidates.push(prefix);
    }
  }

  function buildPrefixCandidates(project) {
    const source = project && typeof project === 'object' ? project : {};
    const candidates = [];

    addCandidate(candidates, source.taskIdPrefix);
    addCandidate(candidates, extractExistingPrefix(source));

    const nameTokens = tokenize(source.name);
    if (nameTokens.length >= 2) {
      addCandidate(
        candidates,
        nameTokens
          .slice(0, 2)
          .map((token) => token[0])
          .join(''),
      );
      addCandidate(candidates, nameTokens[0].slice(0, 2) + nameTokens[1][0]);
      addCandidate(candidates, nameTokens[0].slice(0, 2) + nameTokens[1].slice(0, 2));
    }

    const nameCompact = compact(source.name);
    for (let length = 2; length <= Math.min(nameCompact.length, 6); length += 1) {
      addCandidate(candidates, nameCompact.slice(0, length));
    }

    const idTokens = tokenize(source.id);
    if (idTokens.length >= 2) {
      addCandidate(
        candidates,
        idTokens
          .slice(0, 2)
          .map((token) => token[0])
          .join(''),
      );
    }

    const idCompact = compact(source.id);
    for (let length = 2; length <= Math.min(idCompact.length, 6); length += 1) {
      addCandidate(candidates, idCompact.slice(0, length));
    }

    addCandidate(candidates, 'TS');
    return candidates;
  }

  function nextPrefixCandidate(base, usedPrefixes) {
    const normalizedBase = normalizePrefix(base) || 'TS';
    const stem = normalizedBase.slice(0, MAX_PREFIX_LENGTH - 2);
    let counter = 2;
    let candidate;
    do {
      candidate = normalizePrefix(`${stem}${counter}`);
      counter += 1;
    } while (usedPrefixes.has(candidate));
    return candidate;
  }

  function migrateProjectTaskIds(project, prefix) {
    if (!project || !Array.isArray(project.tasks)) {
      return false;
    }

    const assignedPrefix = normalizePrefix(prefix) || 'TS';
    const tasks = project.tasks.filter(
      (task) => task && typeof task === 'object' && !task.isDivider,
    );
    const usedNumbers = new Set();
    const reservedNumbers = new Map();

    tasks.forEach((task) => {
      const parsed = parseTaskId(task.id);
      if (
        parsed &&
        parsed.prefix === assignedPrefix &&
        !usedNumbers.has(parsed.number)
      ) {
        reservedNumbers.set(task, parsed.number);
        usedNumbers.add(parsed.number);
      }
    });

    let nextNumber = 1;
    const allocateNumber = () => {
      while (usedNumbers.has(nextNumber)) {
        nextNumber += 1;
      }
      const number = nextNumber;
      usedNumbers.add(number);
      nextNumber += 1;
      return number;
    };

    let changed = false;
    tasks.forEach((task) => {
      let number;
      if (reservedNumbers.has(task)) {
        number = reservedNumbers.get(task);
      } else {
        const parsed = parseTaskId(task.id);
        if (parsed && !usedNumbers.has(parsed.number)) {
          number = parsed.number;
          usedNumbers.add(number);
        } else {
          number = allocateNumber();
        }
      }

      const nextId = formatTaskId(assignedPrefix, number);
      if (task.id !== nextId) {
        task.id = nextId;
        changed = true;
      }
    });

    return changed;
  }

  function ensureUniqueProjectTaskIdPrefixes(projects) {
    if (!Array.isArray(projects)) {
      return false;
    }

    const usedPrefixes = new Set();
    const prefixByProject = new Map();
    const projectList = projects.filter(
      (project) => project && typeof project === 'object',
    );

    projectList.forEach((project) => {
      const explicitPrefix = normalizePrefix(project.taskIdPrefix);
      if (explicitPrefix && !usedPrefixes.has(explicitPrefix)) {
        usedPrefixes.add(explicitPrefix);
        prefixByProject.set(project, explicitPrefix);
      }
    });

    projectList.forEach((project) => {
      if (prefixByProject.has(project)) {
        return;
      }

      const candidates = buildPrefixCandidates(project);
      let prefix = candidates.find((candidate) => !usedPrefixes.has(candidate));
      if (!prefix) {
        prefix = nextPrefixCandidate(candidates[0] || 'TS', usedPrefixes);
      }
      usedPrefixes.add(prefix);
      prefixByProject.set(project, prefix);
    });

    let changed = false;
    projectList.forEach((project) => {
      const prefix = prefixByProject.get(project);
      if (!prefix) {
        return;
      }
      if (project.taskIdPrefix !== prefix) {
        project.taskIdPrefix = prefix;
        changed = true;
      }
      if (migrateProjectTaskIds(project, prefix)) {
        changed = true;
      }
    });

    return changed;
  }

  function getTaskIdPrefix(project, projects) {
    if (!project || typeof project !== 'object') {
      return 'TS';
    }

    const storedPrefix = normalizePrefix(project.taskIdPrefix);
    if (storedPrefix) {
      return storedPrefix;
    }

    const projectList = Array.isArray(projects) ? projects : [];
    if (projectList.includes(project)) {
      ensureUniqueProjectTaskIdPrefixes(projectList);
      const assignedPrefix = normalizePrefix(project.taskIdPrefix);
      if (assignedPrefix) {
        return assignedPrefix;
      }
    }

    return buildPrefixCandidates(project)[0] || 'TS';
  }

  function generateTaskId(project, projects) {
    const prefix = getTaskIdPrefix(project, projects);
    const usedNumbers = new Set();
    const tasks = project && Array.isArray(project.tasks) ? project.tasks : [];
    tasks.forEach((task) => {
      if (task && task.isDivider) {
        return;
      }
      const parsed = parseTaskId(task && task.id);
      if (parsed && parsed.prefix === prefix) {
        usedNumbers.add(parsed.number);
      }
    });

    let counter = 1;
    while (usedNumbers.has(counter)) {
      counter += 1;
    }
    return formatTaskId(prefix, counter);
  }

  return {
    ensureUniqueProjectTaskIdPrefixes,
    extractExistingPrefix,
    formatTaskId,
    generateTaskId,
    getDisplayedTaskId,
    getTaskIdPrefix,
    normalizePrefix,
    parseTaskId,
  };
});
