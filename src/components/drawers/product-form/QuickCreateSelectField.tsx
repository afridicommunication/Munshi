import React from 'react';
import { Plus } from '../../icons';
import { Button, FormField, Input, Select } from '../../ui';

interface QuickCreateSelectFieldProps {
  label: string;
  canCreate: boolean;
  isCreating: boolean;
  onToggleCreate: () => void;
  createLabel: string;
  createValue: string;
  onCreateValueChange: (val: string) => void;
  createPlaceholder: string;
  onSaveCreate: () => void;
  selectValue: string;
  onSelectChange: (val: string) => void;
  searchPlaceholder: string;
  options: Array<{ id: string; name: string }>;
}

export const QuickCreateSelectField: React.FC<QuickCreateSelectFieldProps> = ({
  label,
  canCreate,
  isCreating,
  onToggleCreate,
  createLabel,
  createValue,
  onCreateValueChange,
  createPlaceholder,
  onSaveCreate,
  selectValue,
  onSelectChange,
  searchPlaceholder,
  options,
}) => {
  return (
    <FormField
      label={label}
      labelTone="uppercase"
      action={
        canCreate ? (
          <button
            type="button"
            onClick={onToggleCreate}
            className="text-xs text-primary hover:underline flex items-center gap-1 font-semibold cursor-pointer"
          >
            {isCreating ? (
              <span>Close</span>
            ) : (
              <>
                <Plus className="w-3 h-3" />
                <span>{createLabel}</span>
              </>
            )}
          </button>
        ) : undefined
      }
    >
      {isCreating && canCreate ? (
        <div className="flex items-center gap-1.5 p-2 bg-[#f2f5ef] border border-[#dde5dc] rounded-lg">
          <Input
            inputSize="sm"
            value={createValue}
            onChange={(e) => onCreateValueChange(e.target.value)}
            placeholder={createPlaceholder}
            className="rounded-md"
          />
          <Button size="sm" variant="primary" type="button" onClick={onSaveCreate}>
            Save
          </Button>
        </div>
      ) : (
        <Select
          searchable
          searchPlaceholder={searchPlaceholder}
          value={selectValue}
          onChange={(e) => onSelectChange(e.target.value)}
        >
          {options.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.name}
            </option>
          ))}
        </Select>
      )}
    </FormField>
  );
};
