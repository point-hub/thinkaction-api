export interface IProgressSummary {
  _id: string
  goal_id: string
  caption: string
  media_url?: string
  thumbnail_url?: string
  created_at: Date
}

export interface ICommentEntity {
  _id?: string
  goal_id?: string
  parent_id?: string
  progress_id?: string | null
  progress?: IProgressSummary | null
  comment?: string
  mentions?: {
    _id: string
    label: string
    link?: string
  }[]
  created_by_id?: string
  created_at?: Date
  updated_at?: Date
}
