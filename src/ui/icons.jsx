// =====================================================================
//  K-CORE · Значки
//
//  Один набір на всю програму — тонкі контурні значки (lucide). Сторінки
//  беруть їх звідси під звичними назвами (FaCheck, FaPlus…), тож щоб
//  замінити значок усюди, досить змінити один рядок тут.
//
//  Контурний значок читається дрібніше за суцільний, тому числовий size
//  трохи збільшуємо, а найдрібнішим робимо товщу лінію.
// =====================================================================

import React, { forwardRef } from 'react';
import {
    Archive as ArchiveGlyph, ArrowDown as ArrowDownGlyph, ArrowDownWideNarrow as ArrowDownWideNarrowGlyph, ArrowLeft as ArrowLeftGlyph,
    ArrowLeftRight as ArrowLeftRightGlyph, ArrowRight as ArrowRightGlyph, ArrowUp as ArrowUpGlyph, ArrowUpNarrowWide as ArrowUpNarrowWideGlyph,
    Ban as BanGlyph, Banknote as BanknoteGlyph, BedDouble as BedDoubleGlyph, Bell as BellGlyph,
    Bookmark as BookmarkGlyph, Bot as BotGlyph, Box as BoxGlyph, Boxes as BoxesGlyph,
    BriefcaseBusiness as BriefcaseBusinessGlyph, Building2 as Building2Glyph, CakeSlice as CakeSliceGlyph, CalendarCheck as CalendarCheckGlyph,
    CalendarDays as CalendarDaysGlyph, CalendarPlus as CalendarPlusGlyph, Camera as CameraGlyph, CarFront as CarFrontGlyph,
    ChartColumn as ChartColumnGlyph, ChartNoAxesCombined as ChartNoAxesCombinedGlyph, Check as CheckGlyph, CheckCheck as CheckCheckGlyph,
    ChevronDown as ChevronDownGlyph, ChevronLeft as ChevronLeftGlyph, ChevronRight as ChevronRightGlyph, ChevronUp as ChevronUpGlyph,
    Circle as CircleGlyph, CircleAlert as CircleAlertGlyph, CircleCheck as CircleCheckGlyph, CircleQuestionMark as CircleQuestionMarkGlyph,
    CircleUserRound as CircleUserRoundGlyph, ClipboardCheck as ClipboardCheckGlyph, ClipboardList as ClipboardListGlyph, Clock3 as Clock3Glyph,
    CloudUpload as CloudUploadGlyph, Coins as CoinsGlyph, ConciergeBell as ConciergeBellGlyph, Copy as CopyGlyph,
    Cpu as CpuGlyph, CreditCard as CreditCardGlyph, DollarSign as DollarSignGlyph, Download as DownloadGlyph,
    DraftingCompass as DraftingCompassGlyph, Ellipsis as EllipsisGlyph, ExternalLink as ExternalLinkGlyph, Eye as EyeGlyph,
    EyeOff as EyeOffGlyph, File as FileGlyph, FileImage as FileImageGlyph, FilePenLine as FilePenLineGlyph,
    FileSpreadsheet as FileSpreadsheetGlyph, FileText as FileTextGlyph, FileType as FileTypeGlyph, Flag as FlagGlyph,
    Folder as FolderGlyph, FolderOpen as FolderOpenGlyph, Fuel as FuelGlyph, Globe as GlobeGlyph,
    Handshake as HandshakeGlyph, HardHat as HardHatGlyph, Hash as HashGlyph, HeartCrack as HeartCrackGlyph,
    History as HistoryGlyph, Hourglass as HourglassGlyph, House as HouseGlyph, IdCard as IdCardGlyph,
    Image as ImageGlyph, Inbox as InboxGlyph, Info as InfoGlyph, KeyRound as KeyRoundGlyph,
    Keyboard as KeyboardGlyph, Landmark as LandmarkGlyph, Layers as LayersGlyph, LayoutGrid as LayoutGridGlyph,
    List as ListGlyph, ListChecks as ListChecksGlyph, ListFilter as ListFilterGlyph, LoaderCircle as LoaderCircleGlyph,
    Lock as LockGlyph, LockOpen as LockOpenGlyph, LogIn as LogInGlyph, LogOut as LogOutGlyph,
    Luggage as LuggageGlyph, Mail as MailGlyph, MapPin as MapPinGlyph, Menu as MenuGlyph,
    Merge as MergeGlyph, MessageCircleMore as MessageCircleMoreGlyph, MessageSquare as MessageSquareGlyph, Milestone as MilestoneGlyph,
    Minus as MinusGlyph, Moon as MoonGlyph, MoveHorizontal as MoveHorizontalGlyph, Network as NetworkGlyph,
    NotebookPen as NotebookPenGlyph, Package as PackageGlyph, PackageCheck as PackageCheckGlyph, PackageOpen as PackageOpenGlyph, PanelsTopLeft as PanelsTopLeftGlyph,
    Paperclip as PaperclipGlyph, Pause as PauseGlyph, Pencil as PencilGlyph, Phone as PhoneGlyph,
    PhoneOff as PhoneOffGlyph, Pin as PinGlyph, Plane as PlaneGlyph, Plus as PlusGlyph,
    Printer as PrinterGlyph, RadioTower as RadioTowerGlyph, ReceiptText as ReceiptTextGlyph, Redo2 as Redo2Glyph,
    RefreshCw as RefreshCwGlyph, Route as RouteGlyph, Ruler as RulerGlyph, Save as SaveGlyph,
    Scale as ScaleGlyph, Scissors as ScissorsGlyph, Search as SearchGlyph, Send as SendGlyph,
    Settings as SettingsGlyph, Share2 as Share2Glyph, ShieldCheck as ShieldCheckGlyph, ShoppingCart as ShoppingCartGlyph,
    SlidersHorizontal as SlidersHorizontalGlyph, Smartphone as SmartphoneGlyph, Star as StarGlyph, StickyNote as StickyNoteGlyph,
    Sun as SunGlyph, Tag as TagGlyph, Tags as TagsGlyph, Timer as TimerGlyph,
    Trash2 as Trash2Glyph, TreePalm as TreePalmGlyph, TriangleAlert as TriangleAlertGlyph, Truck as TruckGlyph,
    Undo2 as Undo2Glyph, UserRound as UserRoundGlyph, UserRoundCheck as UserRoundCheckGlyph, UserRoundPen as UserRoundPenGlyph,
    UserRoundPlus as UserRoundPlusGlyph, UserRoundX as UserRoundXGlyph, UsersRound as UsersRoundGlyph, Wallet as WalletGlyph,
    WandSparkles as WandSparklesGlyph, Warehouse as WarehouseGlyph, Wifi as WifiGlyph, Workflow as WorkflowGlyph,
    Wrench as WrenchGlyph, X as XGlyph, Zap as ZapGlyph, ZoomIn as ZoomInGlyph,
    ZoomOut as ZoomOutGlyph,
    BatteryMedium as BatteryMediumGlyph, Server as ServerGlyph, CircleX as CircleXGlyph,
} from 'lucide-react';

const SCALE = 1.2;

const icon = (Glyph, { solid = false } = {}) => {
    const Icon = forwardRef(({ size = '1em', className = '', strokeWidth, ...rest }, ref) => {
        const px = typeof size === 'number' ? size : null;
        const side = px ? Math.round(px * (solid ? 1 : SCALE)) : size;
        return (
            <Glyph
                ref={ref}
                size={side}
                strokeWidth={strokeWidth ?? (px && px <= 11 ? 2.4 : 2)}
                fill={solid ? 'currentColor' : 'none'}
                aria-hidden="true"
                className={`flex-shrink-0 ${className}`}
                {...rest}
            />
        );
    });
    Icon.displayName = Glyph.displayName;
    return Icon;
};

export const FaArchive = /* @__PURE__ */ icon(ArchiveGlyph);
export const FaArrowDown = /* @__PURE__ */ icon(ArrowDownGlyph);
export const FaArrowLeft = /* @__PURE__ */ icon(ArrowLeftGlyph);
export const FaArrowRight = /* @__PURE__ */ icon(ArrowRightGlyph);
export const FaArrowUp = /* @__PURE__ */ icon(ArrowUpGlyph);
export const FaArrowsAltH = /* @__PURE__ */ icon(MoveHorizontalGlyph);
export const FaBalanceScale = /* @__PURE__ */ icon(ScaleGlyph);
export const FaBan = /* @__PURE__ */ icon(BanGlyph);
export const FaBars = /* @__PURE__ */ icon(MenuGlyph);
export const FaBed = /* @__PURE__ */ icon(BedDoubleGlyph);
export const FaBell = /* @__PURE__ */ icon(BellGlyph);
export const FaBirthdayCake = /* @__PURE__ */ icon(CakeSliceGlyph);
export const FaBolt = /* @__PURE__ */ icon(ZapGlyph);
export const FaBookmark = /* @__PURE__ */ icon(BookmarkGlyph);
export const FaBox = /* @__PURE__ */ icon(PackageGlyph);
export const FaBoxOpen = /* @__PURE__ */ icon(PackageOpenGlyph);
export const FaBoxes = /* @__PURE__ */ icon(BoxesGlyph);
export const FaBriefcase = /* @__PURE__ */ icon(BriefcaseBusinessGlyph);
export const FaBroadcastTower = /* @__PURE__ */ icon(RadioTowerGlyph);
export const FaBuilding = /* @__PURE__ */ icon(Building2Glyph);
export const FaCalendarAlt = /* @__PURE__ */ icon(CalendarDaysGlyph);
export const FaCalendarCheck = /* @__PURE__ */ icon(CalendarCheckGlyph);
export const FaCalendarDay = /* @__PURE__ */ icon(CalendarDaysGlyph);
export const FaCalendarPlus = /* @__PURE__ */ icon(CalendarPlusGlyph);
export const FaCamera = /* @__PURE__ */ icon(CameraGlyph);
export const FaCar = /* @__PURE__ */ icon(CarFrontGlyph);
export const FaChartBar = /* @__PURE__ */ icon(ChartColumnGlyph);
export const FaChartLine = /* @__PURE__ */ icon(ChartNoAxesCombinedGlyph);
export const FaCheck = /* @__PURE__ */ icon(CheckGlyph);
export const FaCheckCircle = /* @__PURE__ */ icon(CircleCheckGlyph);
export const FaCheckDouble = /* @__PURE__ */ icon(CheckCheckGlyph);
export const FaChevronDown = /* @__PURE__ */ icon(ChevronDownGlyph);
export const FaChevronLeft = /* @__PURE__ */ icon(ChevronLeftGlyph);
export const FaChevronRight = /* @__PURE__ */ icon(ChevronRightGlyph);
export const FaChevronUp = /* @__PURE__ */ icon(ChevronUpGlyph);
export const FaCircle = /* @__PURE__ */ icon(CircleGlyph, { solid: true });
export const FaClipboardCheck = /* @__PURE__ */ icon(ClipboardCheckGlyph);
export const FaClipboardList = /* @__PURE__ */ icon(ClipboardListGlyph);
export const FaClock = /* @__PURE__ */ icon(Clock3Glyph);
export const FaCloudUploadAlt = /* @__PURE__ */ icon(CloudUploadGlyph);
export const FaCog = /* @__PURE__ */ icon(SettingsGlyph);
export const FaCoins = /* @__PURE__ */ icon(CoinsGlyph);
export const FaCommentAlt = /* @__PURE__ */ icon(MessageSquareGlyph);
export const FaCommentDots = /* @__PURE__ */ icon(MessageCircleMoreGlyph);
export const FaCompressArrowsAlt = /* @__PURE__ */ icon(MergeGlyph);
export const FaConciergeBell = /* @__PURE__ */ icon(ConciergeBellGlyph);
export const FaCopy = /* @__PURE__ */ icon(CopyGlyph);
export const FaCreditCard = /* @__PURE__ */ icon(CreditCardGlyph);
export const FaCube = /* @__PURE__ */ icon(BoxGlyph);
export const FaCut = /* @__PURE__ */ icon(ScissorsGlyph);
export const FaDollarSign = /* @__PURE__ */ icon(DollarSignGlyph);
export const FaDownload = /* @__PURE__ */ icon(DownloadGlyph);
export const FaDraftingCompass = /* @__PURE__ */ icon(DraftingCompassGlyph);
export const FaEdit = /* @__PURE__ */ icon(PencilGlyph);
export const FaEllipsisH = /* @__PURE__ */ icon(EllipsisGlyph);
export const FaEnvelope = /* @__PURE__ */ icon(MailGlyph);
export const FaExchangeAlt = /* @__PURE__ */ icon(ArrowLeftRightGlyph);
export const FaExclamationCircle = /* @__PURE__ */ icon(CircleAlertGlyph);
export const FaExclamationTriangle = /* @__PURE__ */ icon(TriangleAlertGlyph);
export const FaExternalLinkAlt = /* @__PURE__ */ icon(ExternalLinkGlyph);
export const FaEye = /* @__PURE__ */ icon(EyeGlyph);
export const FaEyeSlash = /* @__PURE__ */ icon(EyeOffGlyph);
export const FaFileAlt = /* @__PURE__ */ icon(FileTextGlyph);
export const FaFileExcel = /* @__PURE__ */ icon(FileSpreadsheetGlyph);
export const FaFileImage = /* @__PURE__ */ icon(FileImageGlyph);
export const FaFileInvoice = /* @__PURE__ */ icon(ReceiptTextGlyph);
export const FaFileInvoiceDollar = /* @__PURE__ */ icon(FileTextGlyph);
export const FaFilePdf = /* @__PURE__ */ icon(FileTextGlyph);
export const FaFileSignature = /* @__PURE__ */ icon(FilePenLineGlyph);
export const FaFileWord = /* @__PURE__ */ icon(FileTypeGlyph);
export const FaFilter = /* @__PURE__ */ icon(ListFilterGlyph);
export const FaFlagCheckered = /* @__PURE__ */ icon(FlagGlyph);
export const FaFolder = /* @__PURE__ */ icon(FolderGlyph);
export const FaFolderOpen = /* @__PURE__ */ icon(FolderOpenGlyph);
export const FaFunnelDollar = /* @__PURE__ */ icon(InboxGlyph);
export const FaGasPump = /* @__PURE__ */ icon(FuelGlyph);
export const FaGlobe = /* @__PURE__ */ icon(GlobeGlyph);
export const FaHandshake = /* @__PURE__ */ icon(HandshakeGlyph);
export const FaHardHat = /* @__PURE__ */ icon(HardHatGlyph);
export const FaHashtag = /* @__PURE__ */ icon(HashGlyph);
export const FaHeartBroken = /* @__PURE__ */ icon(HeartCrackGlyph);
export const FaHistory = /* @__PURE__ */ icon(HistoryGlyph);
export const FaHome = /* @__PURE__ */ icon(HouseGlyph);
export const FaHourglassHalf = /* @__PURE__ */ icon(HourglassGlyph);
export const FaIdCard = /* @__PURE__ */ icon(IdCardGlyph);
export const FaImage = /* @__PURE__ */ icon(ImageGlyph);
export const FaInbox = /* @__PURE__ */ icon(InboxGlyph);
export const FaInfoCircle = /* @__PURE__ */ icon(InfoGlyph);
export const FaKey = /* @__PURE__ */ icon(KeyRoundGlyph);
export const FaKeyboard = /* @__PURE__ */ icon(KeyboardGlyph);
export const FaLayerGroup = /* @__PURE__ */ icon(LayersGlyph);
export const FaList = /* @__PURE__ */ icon(ListGlyph);
export const FaListUl = /* @__PURE__ */ icon(ListGlyph);
export const FaLock = /* @__PURE__ */ icon(LockGlyph);
export const FaLockOpen = /* @__PURE__ */ icon(LockOpenGlyph);
export const FaMagic = /* @__PURE__ */ icon(WandSparklesGlyph);
export const FaMapMarkerAlt = /* @__PURE__ */ icon(MapPinGlyph);
export const FaMapPin = /* @__PURE__ */ icon(MapPinGlyph);
export const FaMicrochip = /* @__PURE__ */ icon(CpuGlyph);
export const FaMinus = /* @__PURE__ */ icon(MinusGlyph);
export const FaMobileAlt = /* @__PURE__ */ icon(SmartphoneGlyph);
export const FaMoneyBillAlt = /* @__PURE__ */ icon(BanknoteGlyph);
export const FaMoneyBillWave = /* @__PURE__ */ icon(BanknoteGlyph);
export const FaMoon = /* @__PURE__ */ icon(MoonGlyph);
export const FaNotesMedical = /* @__PURE__ */ icon(NotebookPenGlyph);
export const FaPaperPlane = /* @__PURE__ */ icon(SendGlyph);
export const FaPaperclip = /* @__PURE__ */ icon(PaperclipGlyph);
export const FaPause = /* @__PURE__ */ icon(PauseGlyph);
export const FaPen = /* @__PURE__ */ icon(PencilGlyph);
export const FaPhone = /* @__PURE__ */ icon(PhoneGlyph);
export const FaPhoneAlt = /* @__PURE__ */ icon(PhoneGlyph);
export const FaPhoneSlash = /* @__PURE__ */ icon(PhoneOffGlyph);
export const FaPlane = /* @__PURE__ */ icon(PlaneGlyph);
export const FaPlus = /* @__PURE__ */ icon(PlusGlyph);
export const FaPrint = /* @__PURE__ */ icon(PrinterGlyph);
export const FaProjectDiagram = /* @__PURE__ */ icon(WorkflowGlyph);
export const FaQuestion = /* @__PURE__ */ icon(CircleQuestionMarkGlyph);
export const FaQuestionCircle = /* @__PURE__ */ icon(CircleQuestionMarkGlyph);
export const FaRedo = /* @__PURE__ */ icon(Redo2Glyph);
export const FaRegFile = /* @__PURE__ */ icon(FileGlyph);
export const FaRoad = /* @__PURE__ */ icon(MilestoneGlyph);
export const FaRobot = /* @__PURE__ */ icon(BotGlyph);
export const FaRoute = /* @__PURE__ */ icon(RouteGlyph);
export const FaRulerCombined = /* @__PURE__ */ icon(RulerGlyph);
export const FaSave = /* @__PURE__ */ icon(SaveGlyph);
export const FaSearch = /* @__PURE__ */ icon(SearchGlyph);
export const FaSearchMinus = /* @__PURE__ */ icon(ZoomOutGlyph);
export const FaSearchPlus = /* @__PURE__ */ icon(ZoomInGlyph);
export const FaShareAlt = /* @__PURE__ */ icon(Share2Glyph);
export const FaShieldAlt = /* @__PURE__ */ icon(ShieldCheckGlyph);
export const FaShoppingCart = /* @__PURE__ */ icon(ShoppingCartGlyph);
export const FaShuttleVan = /* @__PURE__ */ icon(TruckGlyph);
export const FaSignInAlt = /* @__PURE__ */ icon(LogInGlyph);
export const FaSignOutAlt = /* @__PURE__ */ icon(LogOutGlyph);
export const FaSitemap = /* @__PURE__ */ icon(NetworkGlyph);
export const FaSlidersH = /* @__PURE__ */ icon(SlidersHorizontalGlyph);
export const FaSolarPanel = /* @__PURE__ */ icon(PanelsTopLeftGlyph);
export const FaSortAmountDown = /* @__PURE__ */ icon(ArrowDownWideNarrowGlyph);
export const FaSortAmountUp = /* @__PURE__ */ icon(ArrowUpNarrowWideGlyph);
export const FaSortDown = /* @__PURE__ */ icon(ChevronDownGlyph);
export const FaSortUp = /* @__PURE__ */ icon(ChevronUpGlyph);
export const FaSpinner = /* @__PURE__ */ icon(LoaderCircleGlyph);
export const FaStar = /* @__PURE__ */ icon(StarGlyph, { solid: true });
export const FaStickyNote = /* @__PURE__ */ icon(StickyNoteGlyph);
export const FaStopwatch = /* @__PURE__ */ icon(TimerGlyph);
export const FaSuitcase = /* @__PURE__ */ icon(LuggageGlyph);
export const FaSun = /* @__PURE__ */ icon(SunGlyph);
export const FaSyncAlt = /* @__PURE__ */ icon(RefreshCwGlyph);
export const FaTag = /* @__PURE__ */ icon(TagGlyph);
export const FaTags = /* @__PURE__ */ icon(TagsGlyph);
export const FaTasks = /* @__PURE__ */ icon(ListChecksGlyph);
export const FaTelegramPlane = /* @__PURE__ */ icon(SendGlyph);
export const FaThLarge = /* @__PURE__ */ icon(LayoutGridGlyph);
export const FaThumbtack = /* @__PURE__ */ icon(PinGlyph);
export const FaTimes = /* @__PURE__ */ icon(XGlyph);
export const FaToolbox = /* @__PURE__ */ icon(WrenchGlyph);
export const FaTools = /* @__PURE__ */ icon(WrenchGlyph);
export const FaTrash = /* @__PURE__ */ icon(Trash2Glyph);
export const FaTruck = /* @__PURE__ */ icon(TruckGlyph);
export const FaTruckLoading = /* @__PURE__ */ icon(TruckGlyph);
export const FaUmbrellaBeach = /* @__PURE__ */ icon(TreePalmGlyph);
export const FaUndo = /* @__PURE__ */ icon(Undo2Glyph);
export const FaUniversity = /* @__PURE__ */ icon(LandmarkGlyph);
export const FaUnlock = /* @__PURE__ */ icon(LockOpenGlyph);
export const FaUser = /* @__PURE__ */ icon(UserRoundGlyph);
export const FaUserCheck = /* @__PURE__ */ icon(UserRoundCheckGlyph);
export const FaUserCircle = /* @__PURE__ */ icon(CircleUserRoundGlyph);
export const FaUserClock = /* @__PURE__ */ icon(HourglassGlyph);
export const FaUserEdit = /* @__PURE__ */ icon(UserRoundPenGlyph);
export const FaUserFriends = /* @__PURE__ */ icon(UsersRoundGlyph);
export const FaUserPlus = /* @__PURE__ */ icon(UserRoundPlusGlyph);
export const FaUserShield = /* @__PURE__ */ icon(ShieldCheckGlyph);
export const FaUserSlash = /* @__PURE__ */ icon(UserRoundXGlyph);
export const FaUserTie = /* @__PURE__ */ icon(UserRoundGlyph);
export const FaUsers = /* @__PURE__ */ icon(UsersRoundGlyph);
export const FaWallet = /* @__PURE__ */ icon(WalletGlyph);
export const FaWarehouse = /* @__PURE__ */ icon(WarehouseGlyph);
export const FaWifi = /* @__PURE__ */ icon(WifiGlyph);
export const FaWrench = /* @__PURE__ */ icon(WrenchGlyph);

export const FaBatteryHalf = /* @__PURE__ */ icon(BatteryMediumGlyph);
export const FaServer = /* @__PURE__ */ icon(ServerGlyph);
export const FaTimesCircle = /* @__PURE__ */ icon(CircleXGlyph);
export const FaPencilAlt = /* @__PURE__ */ icon(PencilGlyph);

// Значки головного меню й розділів — як у дизайн-карті
export const NavToday = FaHome;
export const NavTasks = FaTasks;
export const NavPlanning = FaCalendarAlt;
export const NavLeads = FaInbox;
export const NavClients = FaUsers;
export const NavOffers = FaFileAlt;
export const NavObjects = FaSolarPanel;
export const NavSupply = /* @__PURE__ */ icon(PackageCheckGlyph);
export const NavStock = FaWarehouse;
export const NavTeam = FaHardHat;
export const NavPayments = FaWallet;
export const NavAnalytics = FaChartLine;
export const NavDocuments = FaFolderOpen;
export const NavPartners = FaHandshake;
export const NavAccess = FaUserShield;
