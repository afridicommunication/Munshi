import React, { useEffect, useState } from 'react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { useApp } from '../../context/AppContext';
import { Category, Brand, Shelf } from '../../types';

export const AddCategoryModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  category?: Category | null;
}> = ({ isOpen, onClose, category }) => {
  const { addCategory, updateCategory } = useApp();
  const [name, setName] = useState(category?.name || '');
  const [description, setDescription] = useState(category?.description || '');
  const [status, setStatus] = useState<'active' | 'inactive'>(category?.status || 'active');

  useEffect(() => {
    if (!isOpen) return;
    setName(category?.name || '');
    setDescription(category?.description || '');
    setStatus(category?.status || 'active');
  }, [isOpen, category]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const res = category
      ? updateCategory(category.id, { name: name.trim(), description: description.trim(), status })
      : addCategory({ name: name.trim(), description: description.trim(), status });
    if (res.success) onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={category ? 'Edit Category' : 'Add New Category'}
      maxWidth="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit}>
            {category ? 'Save' : 'Add Category'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Category Name"
          requiredIndicator
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Fast Chargers, Cables"
        />
        <Input
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional notes"
        />
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </Select>
      </form>
    </Modal>
  );
};

export const AddBrandModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  brand?: Brand | null;
}> = ({ isOpen, onClose, brand }) => {
  const { addBrand, updateBrand } = useApp();
  const [name, setName] = useState(brand?.name || '');
  const [status, setStatus] = useState<'active' | 'inactive'>(brand?.status || 'active');

  useEffect(() => {
    if (!isOpen) return;
    setName(brand?.name || '');
    setStatus(brand?.status || 'active');
  }, [isOpen, brand]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const res = brand
      ? updateBrand(brand.id, { name: name.trim(), status })
      : addBrand({ name: name.trim(), status });
    if (res.success) onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={brand ? 'Edit Brand' : 'Add New Brand'}
      maxWidth="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit}>
            {brand ? 'Save' : 'Add Brand'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Brand Name"
          requiredIndicator
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Baseus, Anker, Ugreen"
        />
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </Select>
      </form>
    </Modal>
  );
};

export const AddShelfModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  shelf?: Shelf | null;
}> = ({ isOpen, onClose, shelf }) => {
  const { addShelf, updateShelf } = useApp();
  const [shelfNumber, setShelfNumber] = useState(shelf?.shelfNumber || '');
  const [name, setName] = useState(shelf?.name || '');
  const [description, setDescription] = useState(shelf?.description || '');
  const [status, setStatus] = useState<'active' | 'inactive'>(shelf?.status || 'active');

  useEffect(() => {
    if (!isOpen) return;
    setShelfNumber(shelf?.shelfNumber || '');
    setName(shelf?.name || '');
    setDescription(shelf?.description || '');
    setStatus(shelf?.status || 'active');
  }, [isOpen, shelf]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedNumber = shelfNumber.trim();
    if (!trimmedNumber) return;
    const trimmedName = name.trim() || trimmedNumber;
    const trimmedDesc = description.trim();

    const res = shelf
      ? updateShelf(shelf.id, {
          shelfNumber: trimmedNumber,
          name: trimmedName,
          description: trimmedDesc,
          status,
        })
      : addShelf({
          shelfNumber: trimmedNumber,
          name: trimmedName,
          description: trimmedDesc,
          warehouseId: 'wh-main',
          status,
        });

    if (res.success) {
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={shelf ? 'Edit Shelf' : 'Add New Shelf'}
      maxWidth="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit} disabled={!shelfNumber.trim()}>
            {shelf ? 'Save Changes' : 'Create Shelf'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Shelf Code / Number"
          requiredIndicator
          value={shelfNumber}
          onChange={(e) => setShelfNumber(e.target.value)}
          placeholder="e.g. SH-09 or Rack A1"
        />
        <Input
          label="Shelf Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Front Display - Fast Chargers"
        />
        <Input
          label="Location Notes"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="e.g. Ground floor aisle 2"
        />
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}>
          <option value="active">Active (In Use)</option>
          <option value="inactive">Inactive</option>
        </Select>
      </form>
    </Modal>
  );
};

