const CONCERT_STATUSES = ["Draft", "Upcoming", "On_Sale", "Past"] as const;
export type ConcertStatus = (typeof CONCERT_STATUSES)[number];

export interface ConcertPerformance {
  dateDisplay: string;
  venueName: string;
  venueAddress?: string;
  label?: string;
  /** Normalized YYYY-MM-DD performance date for calendar calculations */
  isoDate?: string;
}

export interface ConcertEvent {
  slug: string;
  title: string;
  datesDisplay: string;
  venueName: string;
  venueAddress: string;
  description: string;
  ttEventSeriesId: string;
  status: ConcertStatus;
  heroImageUrl?: string;
  posterImageUrl?: string;
  performances?: ConcertPerformance[];
  boxOfficeNote?: string;
}

export interface ResolvedTicketTailorEntry {
  label: string;
  widgetUrl: string;
  publicUrl: string;
  isExternal?: boolean;
  isFree?: boolean;
  externalProvider?: string;
}

export interface MediaItem {
  id: string;
  title: string;
  subtitle: string;
  youtubeUrl: string;
  category: string;
  description?: string;
}

export interface InstagramPostCard {
  id: string;
  shortcode: string;
  url: string;
  embedUrl: string;
  imageUrl?: string;
  caption?: string;
  timestamp?: string;
  mediaType?: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
}

export interface InstagramShowcase {
  profileUrl: string;
  handle: string;
  posts: InstagramPostCard[];
}

export interface PortalConfig {
  Choir_Name: string;
  Conductor_Name?: string;
  Conductor_Email: string;
  Associate_Director_Email?: string;
  Manager_Email: string;
  Attendance_Admin_Emails?: string;
  Absence_Notification_Emails?: string;
  Notify_All_Admins_On_Absence?: string;
  Repertoire_Drive_Folder_ID: string;
  Handbook_Google_Doc_ID: string;
  Strategic_Plan_Google_Doc_ID: string;
  Season_Pass_TT_Widget_URL: string;
  Portal_Announcement: string;
  Calendar_Timezone: string;
  YouTube_URL: string;
  Instagram_URL: string;
  Facebook_URL: string;
  MailerLite_Group_ID?: string;
  // Official Contact Info
  Contact_Email?: string;
  Contact_Phone?: string;
  Contact_Address?: string;
  // Dynamic Content & Statements (Editable via Google Sheet Config tab)
  Mission_Statement?: string;
  Vision_Statement?: string;
  Hero_Tagline?: string;
  Hero_Subtitle?: string;
  Hero_Video_URL?: string;
  Hero_Image_URL?: string;
  About_Header_Title?: string;
  About_History_P1?: string;
  About_History_P2?: string;
  Auditions_Blurb?: string;
  Auditions_Timing_Note?: string;
  Auditions_Rehearsal_Cadence?: string;
  Auditions_Process_Note?: string;
  Auditions_Form_URL?: string;
  Auditions_Google_Form_URL?: string;
  Support_Hero_Title?: string;
  Support_Hero_Subtitle?: string;
  Support_Gala_Title?: string;
  Support_Gala_Blurb?: string;
  Support_Matching_Title?: string;
  Support_Matching_Blurb?: string;
  Support_Auditions_Title?: string;
  Support_Auditions_Blurb?: string;
  Tax_Exempt_Disclaimer?: string;
  // Online Giving & Little Green Light Integration
  LGL_Form_URL?: string;
  // Newsletter, Email Signup & Footer Copy
  Newsletter_Category?: string;
  Newsletter_Headline?: string;
  Newsletter_Description?: string;
  Newsletter_Button_Text?: string;
  Footer_About_Blurb?: string;
  Home_Newsletter_Title?: string;
  Home_Newsletter_Description?: string;
  Concerts_Newsletter_Title?: string;
  Concerts_Newsletter_Description?: string;
  // Home Spotlight Control ('concert' | 'recording' | 'friends' or specific media ID)
  Home_Spotlight_Type?: string;
  Home_Spotlight_Media_ID?: string;
  Home_Spotlight_Title?: string;
  Home_Spotlight_Description?: string;
  Spotlight_Type?: string;
  Spotlight_Media_ID?: string;
  // Empty State Copy for Concerts Page
  No_Concerts_Title?: string;
  No_Concerts_Blurb?: string;
  // Dynamic Season & Program Labels
  Current_Season?: string;
  Current_Program_Title?: string;
  Footer_Auditions_Blurb?: string;
  [key: string]: string | undefined;
}

export interface AuditionSubmissionRecord {
  id: string;
  timestamp: string;
  name: string;
  email: string;
  phone: string;
  voicePart: string;
  preparedSelection: string;
  experience: string;
  status: "New" | "Scheduled" | "Auditioned" | "Archived";
}

export interface BoardMember {
  name: string;
  role: string;
  order: number;
  bioNotes?: string;
  active: boolean;
}

export interface LeadershipMember {
  name: string;
  title: string;
  bio: string;
  order: number;
  email?: string;
  imageUrl?: string;
  active: boolean;
}

export interface GivingTier {
  name: string;
  range: string;
  description: string;
  order: number;
  active: boolean;
}
