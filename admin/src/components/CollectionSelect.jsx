import React, { useMemo } from "react";

/**
 * Hierarchical collection dropdown allowing assignment to either a top-level
 * collection or any 1-level subcollection using section._id values.
 */
const CollectionSelect = ({
  sections = [],
  value = "",
  onChange,
  disabled = false,
  placeholder = "Select a collection",
  className = "",
}) => {
  const { topLevel, childrenByParent, hasMatchedValue } = useMemo(() => {
    const parents = sections.filter((s) => !s.parentSection);
    const grouped = new Map();

    for (const sec of sections) {
      if (!sec.parentSection) continue;
      const pid = String(sec.parentSection);
      if (!grouped.has(pid)) grouped.set(pid, []);
      grouped.get(pid).push(sec);
    }

    const matched = Boolean(
      value && sections.some((s) => String(s._id) === String(value)),
    );

    return {
      topLevel: parents,
      childrenByParent: grouped,
      hasMatchedValue: matched,
    };
  }, [sections, value]);

  return (
    <select
      value={disabled ? "" : value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className={className}
    >
      <option value="">{placeholder}</option>
      {!disabled && value && !hasMatchedValue && (
        <option value={value}>{value} (Legacy)</option>
      )}
      {topLevel.map((parent) => {
        const children = childrenByParent.get(String(parent._id)) || [];
        return (
          <React.Fragment key={parent._id}>
            <option value={parent._id}>{parent.name}</option>
            {children.map((sub) => (
              <option key={sub._id} value={sub._id}>
                {`\u00A0\u00A0\u00A0\u21B3 ${parent.name} / ${sub.name}`}
              </option>
            ))}
          </React.Fragment>
        );
      })}
    </select>
  );
};

export default CollectionSelect;
