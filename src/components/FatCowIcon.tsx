export type FatCowName =
  | 'house'
  | 'box'
  | 'package'
  | 'lorry'
  | 'cart'
  | 'money'
  | 'safe'
  | 'creditcards'
  | 'cog'
  | 'group'
  | 'printer'
  | 'shield'
  | 'report'
  | 'calendar'
  | 'lock'
  | 'map'
  | 'basket'
  | 'chart_bar'
  | 'application_view_list'
  | 'arrow_in'
  | 'arrow_switch'
  | 'folder'
  | 'bell'
  | 'user'
  | 'coins'
  | 'receipt'
  | 'umbrella'
  | 'text_list_bullets'
  | 'table_money';

export default function FatCowIcon({ name, size = 24, className = '' }: { name: FatCowName; size?: number; className?: string }) {
  return <img src={`${import.meta.env.BASE_URL}icons/fatcow/${name}.png`} alt="" aria-hidden="true" width={size} height={size} className={`shrink-0 object-contain ${className}`} />;
}
