import { classNames, initials } from '../utils/format';

const SIZES = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-16 w-16 text-xl',
  xl: 'h-20 w-20 text-2xl',
};

export default function Avatar({ user, name, size = 'md', rounded = 'rounded-full', className = '' }) {
  const label = name || user?.fullName || '';
  const picture = user?.profilePicture;

  return (
    <span
      className={classNames(
        'inline-flex shrink-0 items-center justify-center overflow-hidden bg-gold-500 font-bold text-navy-950',
        rounded,
        SIZES[size] || SIZES.md,
        className
      )}
    >
      {picture ? (
        <img src={picture} alt={label ? `${label} profile picture` : 'Profile picture'} className="h-full w-full object-cover" />
      ) : (
        initials(label)
      )}
    </span>
  );
}
