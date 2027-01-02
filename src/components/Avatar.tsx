/** The trader's picture, or the first letter of their name. The picture is a small image kept on the profile. */
export default function Avatar({ profile, className = '' }: {
  profile: { full_name: string; email: string; avatar_path?: string | null } | null;
  className?: string;
}) {
  const photo = profile?.avatar_path?.startsWith('data:image/') ? profile.avatar_path : '';
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center overflow-hidden bg-accent/15 font-semibold text-accent ${className}`}>
      {photo ? <img src={photo} alt="" className="size-full object-cover" /> : (profile?.full_name || profile?.email || '').charAt(0).toUpperCase()}
    </span>
  );
}
