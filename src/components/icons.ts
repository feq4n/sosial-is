import { Award, Bell, BookOpen, Bookmark, Briefcase, CalendarCheck, CalendarDays, ClipboardList, Clock, FileText, Globe, GraduationCap, Heart, Info, Lightbulb, Link as LinkIcon, Mail, MapPin, Megaphone, MessageCircle, Phone, Sparkles, Star, Users, type LucideIcon } from 'lucide-react';
import type { IconName } from '@/lib/siteConfig';

/** Admin panelindən seçilə bilən ikonlar (sürətli keçidlər). Siyahı lib/siteConfig.ts-dəki ICON_NAMES ilə eynidir. */
export const ICONS: Record<IconName, LucideIcon> = {
  CalendarDays, Megaphone, BookOpen, CalendarCheck, GraduationCap, Users, Mail, Phone, FileText, Star, Heart, Bell,
  Info, Link: LinkIcon, Globe, MapPin, Clock, Award, Bookmark, MessageCircle, ClipboardList, Briefcase, Lightbulb, Sparkles,
};
