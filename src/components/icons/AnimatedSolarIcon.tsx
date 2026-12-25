import React from 'react';
import {
  SOLAR_ICON_DATA,
  SOLAR_ICON_META,
  type SolarIconKey,
  type SolarMotionPreset,
  type SolarSvgNode,
} from './solarIconData';

export interface SolarIconProps extends Omit<React.SVGProps<SVGSVGElement>, 'children'> {
  /** Pixel or CSS size (defaults to 24; overridden cleanly by Tailwind w-* / h-* classes). */
  size?: number | string;
  /** Switches to Solar Bold Duotone with a smooth Meta-style spring settle when true. */
  active?: boolean;
  /** Explicit Solar weight override: calm 'line' (line-duotone) or focal 'bold' (bold-duotone). */
  variant?: 'line' | 'bold';
  /** Plays a smooth entrance pop when mounted (ideal for toasts, alerts, and status feedback). */
  animateOnMount?: boolean;
  /** Optional motion preset override. */
  motionPreset?: SolarMotionPreset | 'none';
  /** Accepted for seamless compatibility with previous icon props. */
  strokeWidth?: number | string;
}

export type AppIcon = React.ForwardRefExoticComponent<
  SolarIconProps & React.RefAttributes<SVGSVGElement>
>;

function renderSolarNodes(
  nodes: SolarSvgNode[],
  keyPrefix: string,
  depth = 0
): React.ReactNode {
  return nodes.map((node, index) => {
    const [tag, rawProps, children] = node;
    const key = `${keyPrefix}-${index}`;
    const isLeafGroup = tag === 'g' && depth === 0 && children && children.length > 0;
    const partClass = !isLeafGroup ? `solar-part solar-p${index + 1}` : 'solar-layer-group';
    const mergedClass = rawProps.className ? `${rawProps.className} ${partClass}` : partClass;
    const props = {
      ...rawProps,
      className: mergedClass,
      key,
    };
    if (children && children.length > 0) {
      return React.createElement(tag, props, renderSolarNodes(children, key, depth + 1));
    }
    return React.createElement(tag, props);
  });
}

interface AnimatedSolarIconProps extends SolarIconProps {
  iconKey: SolarIconKey;
}

export const AnimatedSolarIcon = React.forwardRef<SVGSVGElement, AnimatedSolarIconProps>(
  (
    {
      iconKey,
      size = 24,
      active = false,
      variant,
      animateOnMount = false,
      motionPreset,
      strokeWidth: _strokeWidth,
      className = '',
      ...rest
    },
    ref
  ) => {
    const meta = SOLAR_ICON_META[iconKey];
    const iconSet = SOLAR_ICON_DATA[meta.solar];
    const resolvedVariant: 'line' | 'bold' = variant ?? (active ? 'bold' : 'line');
    const nodes = resolvedVariant === 'bold' ? iconSet.bold : iconSet.line;
    const motion = motionPreset ?? meta.motion;

    const glyphClasses = [
      'solar-glyph',
      motion !== 'none' ? `solar-anim-${motion}` : '',
      active ? 'solar-state-active' : '',
      animateOnMount ? 'solar-state-mount' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        aria-hidden={rest['aria-label'] ? undefined : true}
        className={`solar-icon solar-variant-${resolvedVariant} ${className}`.trim()}
        {...rest}
      >
        <g key={`${meta.solar}-${resolvedVariant}`} className={glyphClasses}>
          {renderSolarNodes(nodes, `${meta.solar}-${resolvedVariant}`)}
        </g>
      </svg>
    );
  }
);

AnimatedSolarIcon.displayName = 'AnimatedSolarIcon';

export function createSolarIcon(iconKey: SolarIconKey): AppIcon {
  const Component = React.forwardRef<SVGSVGElement, SolarIconProps>((props, ref) => (
    <AnimatedSolarIcon ref={ref} iconKey={iconKey} {...props} />
  ));
  Component.displayName = `Solar${iconKey}`;
  return Component;
}
