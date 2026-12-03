import React, { ReactNode } from 'react';
import { Button } from './Button';
import { EmptyStateHero, type EmptyStateGuide } from './EmptyStateHero';

export type { EmptyStateGuide, EmptyStateGuideStep, EmptyStateHeroProps } from './EmptyStateHero';
export { EmptyStateHero };

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode | { label: string; onClick: () => void; icon?: ReactNode };
  secondaryAction?: ReactNode | { label: string; onClick: () => void };
  guide?: EmptyStateGuide;
  variant?: 'standard' | 'hero';
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  secondaryAction,
  guide,
  variant = 'standard',
  className = '',
}) => {
  if (variant === 'hero' || guide) {
    return (
      <EmptyStateHero
        icon={icon}
        title={title}
        description={description}
        action={action}
        secondaryAction={secondaryAction}
        guide={guide}
        className={className}
      />
    );
  }

  return (
    <div
      className={`bg-white rounded-2xl p-6 sm:p-8 text-center border border-slate-200 animate-in fade-in duration-300 ${className}`}
    >
      <div className="mx-auto mb-3 text-slate-300 animate-in zoom-in duration-300 delay-75">{icon}</div>
      <h3 className="font-bold text-slate-700 text-sm sm:text-base animate-in slide-in-from-bottom-2 duration-300 delay-100">
        {title}
      </h3>
      {description && (
        <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-snug animate-in slide-in-from-bottom-2 duration-300 delay-150">
          {description}
        </p>
      )}
      {(action || secondaryAction) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 animate-in slide-in-from-bottom-2 duration-300 delay-200">
          {action &&
            (React.isValidElement(action)
              ? action
              : typeof action === 'object' && 'label' in action
                ? (
                    <Button
                      type="button"
                      variant="primary"
                      leftIcon={(action as { icon?: ReactNode }).icon}
                      onClick={(action as { onClick: () => void }).onClick}
                    >
                      {(action as { label: string }).label}
                    </Button>
                  )
                : null)}
          {secondaryAction &&
            (React.isValidElement(secondaryAction)
              ? secondaryAction
              : typeof secondaryAction === 'object' && 'label' in secondaryAction
                ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={(secondaryAction as { onClick: () => void }).onClick}
                    >
                      {(secondaryAction as { label: string }).label}
                    </Button>
                  )
                : null)}
        </div>
      )}
    </div>
  );
};
