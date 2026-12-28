import type { SVGProps } from 'react'
import {
  type IconDefinition,
  faArrowDown,
  faArrowUp,
  faArrowUpRightFromSquare,
  faBars,
  faBell,
  faBookOpen,
  faBriefcase,
  faBullseye,
  faCalendarDays,
  faChartPie,
  faCheck,
  faChevronDown,
  faCircleCheck,
  faCircleDot,
  faCircleExclamation,
  faCircleInfo,
  faCircleQuestion,
  faClipboardCheck,
  faClipboardList,
  faClock,
  faEye,
  faEyeSlash,
  faFlag,
  faFolderOpen,
  faGavel,
  faGear,
  faInbox,
  faKey,
  faLayerGroup,
  faList,
  faListCheck,
  faLock,
  faMagnifyingGlass,
  faPaperclip,
  faPlus,
  faRightFromBracket,
  faRotateLeft,
  faRotateRight,
  faSitemap,
  faSliders,
  faUserGear,
  faTableColumns,
  faTrashCan,
  faTriangleExclamation,
  faUser,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

// Font Awesome Free Solid icons use a single path and inherit the control's colour.
function solid({ iconName, icon: [width, height, , , path] }: IconDefinition) {
  return function Icon({ size = 18, className = '', ...props }: IconProps) {
    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={size}
        height={size}
        className={`hub-icon ${className}`}
        data-icon={iconName}
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
        {...props}
      >
        <path d={Array.isArray(path) ? path.join(' ') : path} />
      </svg>
    )
  }
}

export type HubIcon = ReturnType<typeof solid>
export const AlertTriangle = solid(faTriangleExclamation)
export const ArrowDown = solid(faArrowDown)
export const ArrowUp = solid(faArrowUp)
export const ArrowUpRight = solid(faArrowUpRightFromSquare)
export const Bell = solid(faBell)
export const Briefcase = solid(faBriefcase)
export const CalendarDays = solid(faCalendarDays)
export const ChartNoAxesColumn = solid(faChartPie)
export const Check = solid(faCheck)
export const ChevronDown = solid(faChevronDown)
export const SwitchUser = solid(faUserGear)
export const CircleAlert = solid(faCircleExclamation)
export const CircleCheck = solid(faCircleCheck)
export const CircleDashed = solid(faCircleDot)
export const ClipboardList = solid(faClipboardList)
export const Clock3 = solid(faClock)
export const Columns3 = solid(faTableColumns)
export const Eye = solid(faEye)
export const EyeOff = solid(faEyeSlash)
export const FileCheck2 = solid(faClipboardCheck)
export const Flag = solid(faFlag)
export const FolderKanban = solid(faFolderOpen)
export const Gavel = solid(faGavel)
export const HelpCircle = solid(faCircleQuestion)
export const Inbox = solid(faInbox)
export const Info = solid(faCircleInfo)
export const KeyRound = solid(faKey)
export const Layers = solid(faLayerGroup)
export const LayoutList = solid(faBookOpen)
export const List = solid(faList)
export const ListChecks = solid(faListCheck)
export const LockKeyhole = solid(faLock)
export const LogOut = solid(faRightFromBracket)
export const Menu = solid(faBars)
export const Paperclip = solid(faPaperclip)
export const Plus = solid(faPlus)
export const RotateCcw = solid(faRotateLeft)
export const RotateCw = solid(faRotateRight)
export const Search = solid(faMagnifyingGlass)
export const Settings2 = solid(faGear)
export const SlidersHorizontal = solid(faSliders)
export const Target = solid(faBullseye)
export const Trash2 = solid(faTrashCan)
export const User = solid(faUser)
export const UserRound = solid(faUser)
export const UsersRound = solid(faSitemap)
export const X = solid(faXmark)

export function SidebarPanel() {
  return (
    <svg
      width="20"
      height="18"
      viewBox="0 0 20 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="0.9" y="1" width="18.2" height="16" rx="3.5" />
      <path d="M7 1v16" />
    </svg>
  )
}
