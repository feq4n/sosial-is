import { AtSign, Briefcase, Camera, Globe, MessageCircle, Music, Play, Send, ThumbsUp, type LucideIcon } from 'lucide-react';
import { SOCIAL_PLATFORMS, type SocialPlatform } from '@/lib/siteConfig';
import { useBranding } from '@/services/siteConfig';

const ICON: Record<SocialPlatform, LucideIcon> = {
  instagram: Camera, telegram: Send, youtube: Play, facebook: ThumbsUp, tiktok: Music, linkedin: Briefcase, x: AtSign, whatsapp: MessageCircle, website: Globe,
};

/** Admin panelində (Brend → Sosial şəbəkələr) idarə olunan keçidlər. Siyahı boşdursa heç nə göstərilmir. */
export function SocialLinks({ className = '' }: { className?: string }) {
  const { social } = useBranding();
  const items = social.filter((s) => s.visible);
  if (!items.length) return null;
  return (
    <ul aria-label="Sosial şəbəkələr" className={`flex flex-wrap gap-2 ${className}`}>
      {items.map((s) => {
        const Icon = ICON[s.platform];
        return (
          <li key={s.id}>
            <a href={s.url} target="_blank" rel="noopener noreferrer me" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-sm font-semibold text-muted transition hover:border-brand/50 hover:text-brand">
              <Icon className="size-4" aria-hidden />{SOCIAL_PLATFORMS[s.platform]}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
