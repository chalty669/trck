import React from 'react';
import { Package, Printer, Radio, Smartphone } from 'lucide-react';
import { EquipmentCategory } from '../types';

interface CategoryIconProps {
  category: EquipmentCategory | string;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  category,
  className = 'w-4 h-4',
}) => {
  switch (category) {
    case 'Walkie':
      return <Radio className={className} aria-hidden="true" />;
    case 'Handheld':
      return <Smartphone className={className} aria-hidden="true" />;
    case 'Printer':
      return <Printer className={className} aria-hidden="true" />;
    default:
      return <Package className={className} aria-hidden="true" />;
  }
};
