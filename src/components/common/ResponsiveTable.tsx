/**
 * @deprecated 게시·업무 화면은 `@/shared/components/ui`의 `ResponsiveTable`만 사용한다.
 * 이 모듈은 레거시 import 호환용 thin re-export이며, 모바일 카드 API는 제공하지 않는다.
 */
export {
  ResponsiveTable,
  type ResponsiveColumn,
  type ResponsiveTableProps,
} from '@/shared/components/ui/ResponsiveTable';
