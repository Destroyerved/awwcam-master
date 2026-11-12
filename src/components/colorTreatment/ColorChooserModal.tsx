import { type FC } from 'react';
import { ColorChooser, type ColorChooserProps } from '../common/ColorChooser';

export interface ColorChooserModalProps {
  isOpen: boolean;
  initialColor: string;
  onChange: (hex: string) => void;
  onClose: () => void;
  title?: string;
}

/**
 * Backwards-compatible modal wrapper around the reusable ColorChooser component.
 */
export const ColorChooserModal: FC<ColorChooserModalProps> = ({
  isOpen,
  initialColor,
  onChange,
  onClose,
  title = 'CHOOSE COLOR',
}) => {
  return (
    <ColorChooser
      isOpen={isOpen}
      initialColor={initialColor}
      onChange={(hex) => onChange(hex)}
      onConfirm={(hex) => {
        onChange(hex);
        onClose();
      }}
      onClose={onClose}
      onCancel={onClose}
      title={title}
    />
  );
};

export { ColorChooser };
export type { ColorChooserProps };
export default ColorChooserModal;
