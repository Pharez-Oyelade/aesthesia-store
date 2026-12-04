import React, { useState } from "react";
import { IoClose } from "react-icons/io5";

const ArrayInput = ({
  value = [],
  onChange,
  placeholder = "Type item(s)...",
  suggestions = [],
}) => {
  const [inputValue, setInputValue] = useState("");

  const addTags = (raw) => {
    const newItems = raw
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item && !value.includes(item));

    if (newItems.length > 0) {
      onChange([...value, ...newItems]);
    }
    setInputValue("");
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (inputValue.trim()) {
        addTags(inputValue);
      }
    }
  };

  const toggleSuggestion = (item) => {
    if (value.includes(item)) {
      onChange(value.filter((v) => v !== item));
    } else {
      onChange([...value, item]);
    }
  };

  const removeTag = (indexToRemove) => {
    onChange(value.filter((_, index) => index !== indexToRemove));
  };

  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((item, index) => (
            <span
              key={index}
              className="flex items-center gap-1 bg-gray-100 px-3 py-1 rounded-full text-sm font-medium text-gray-700 border border-gray-200"
            >
              {item}
              <button
                type="button"
                onClick={() => removeTag(index)}
                aria-label={`Remove ${item}`}
                className="text-gray-400 hover:text-red-500 transition p-0.5"
              >
                <IoClose size={16} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <input
          type="text"
          enterKeyHint="done"
          className="flex-1 px-3 py-2 border rounded-lg focus:ring-2 focus:ring-red-200 outline-none transition"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
        />
        <button
          type="button"
          onClick={() => inputValue.trim() && addTags(inputValue)}
          disabled={!inputValue.trim()}
          className="px-4 py-2 bg-red-700 hover:bg-red-800 text-white text-sm font-semibold rounded-lg disabled:opacity-40 transition shrink-0"
        >
          Add
        </button>
      </div>

      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {suggestions.map((item) => {
            const active = value.includes(item);
            return (
              <button
                type="button"
                key={item}
                onClick={() => toggleSuggestion(item)}
                className={`px-2.5 py-1 text-xs rounded-full border transition ${
                  active
                    ? "bg-red-700 text-white border-red-700 font-semibold"
                    : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                }`}
              >
                {active ? "✓ " : "+ "}
                {item}
              </button>
            );
          })}
        </div>
      )}

      <p className="text-xs text-gray-500">
        Tap Add or separate multiple with commas
      </p>
    </div>
  );
};

export default ArrayInput;
