/**
 * 项目数据库类型（供 createWorkBuddyCloud<Database> 使用）。
 *
 * 为什么需要：SDK 的 database.rpc / from 是严格泛型，签名形如
 *   rpc<Fn extends keyof Schema['Functions'], Args extends Schema['Functions'][Fn]['Args']>(...)
 * 若不传 Database 泛型（默认 unknown），Fn 被推导为 never、Args 为 undefined，
 * 于是任何 rpc('list_users', {...}) 都报 TS2345「参数不能赋给 undefined/never」。
 *
 * 本文件按 data-model.md / database-contract.md 的真实表结构与 12 个 RPC 声明类型，
 * 让调用点获得参数与返回值的静态检查。Returns 用宽松表示（unknown[] / Record），
 * 页面再按各自 Row 接口断言——与 supabase 生成的 Database 类型用法一致。
 * 注意：这不是运行时代码，不产生任何请求；仅编译期类型。
 */

export type Database = {
  public: {
    Tables: {
      user_profiles: {
        Row: {
          id: number
          user_id: string
          phone: string | null
          nickname: string | null
          avatar_url: string | null
          avatar_source: string
          email: string | null
          has_password: boolean
          wechat_profile_captured: boolean
          wechat_subject: string | null
          is_admin: boolean
          is_blacklisted: boolean
          registered_at: string
          last_login_at: string | null
          updated_at: string
        }
        Insert: {
          id?: number
          user_id?: string
          phone?: string | null
          nickname?: string | null
          avatar_url?: string | null
          avatar_source?: string
          email?: string | null
          has_password?: boolean
          wechat_profile_captured?: boolean
          wechat_subject?: string | null
          is_admin?: boolean
          is_blacklisted?: boolean
          registered_at?: string
          last_login_at?: string | null
          updated_at?: string
        }
        Update: {
          user_id?: string
          phone?: string | null
          nickname?: string | null
          avatar_url?: string | null
          avatar_source?: string
          email?: string | null
          has_password?: boolean
          wechat_profile_captured?: boolean
          wechat_subject?: string | null
          is_admin?: boolean
          is_blacklisted?: boolean
          last_login_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      admin_applications: {
        Row: {
          id: number
          applicant_user_id: string
          reason: string
          status: string
          review_reason: string | null
          reviewer_user_id: string | null
          reviewed_at: string | null
          created_at: string
        }
        Insert: {
          id?: number
          applicant_user_id?: string
          reason: string
          status?: string
          review_reason?: string | null
          reviewer_user_id?: string | null
          reviewed_at?: string | null
          created_at?: string
        }
        Update: {
          reason?: string
          status?: string
          review_reason?: string | null
          reviewer_user_id?: string | null
          reviewed_at?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          id: number
          user_id: string
          type: string
          title: string
          content: string
          is_read: boolean
          related_application_id: number | null
          created_at: string
        }
        Insert: {
          id?: number
          user_id?: string
          type: string
          title: string
          content: string
          is_read?: boolean
          related_application_id?: number | null
          created_at?: string
        }
        Update: {
          is_read?: boolean
        }
        Relationships: []
      }
      admin_audit_log: {
        Row: {
          id: number
          operator_user_id: string
          action: string
          target_user_id: string
          created_at: string
        }
        Insert: {
          id?: number
          operator_user_id?: string
          action: string
          target_user_id: string
          created_at?: string
        }
        Update: {
          action?: string
          target_user_id?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      is_current_user_blacklisted: { Args: Record<string, never>; Returns: boolean }
      is_current_user_admin: { Args: Record<string, never>; Returns: boolean }
      check_blacklist: { Args: Record<string, never>; Returns: boolean }
      list_users: {
        Args: { page?: number; page_size?: number }
        Returns: Record<string, unknown>[]
      }
      get_user_detail: {
        Args: { target_user_id: string }
        Returns: Record<string, unknown>[]
      }
      reveal_phone: { Args: { target_user_id: string }; Returns: string | null }
      update_last_login: { Args: Record<string, never>; Returns: undefined }
      submit_admin_application: { Args: { reason: string }; Returns: number }
      review_application: {
        Args: { application_id: number; decision: string; reason: string }
        Returns: boolean
      }
      set_blacklist: {
        Args: { target: string; blacklisted: boolean }
        Returns: boolean
      }
      set_admin: {
        Args: { target: string; new_value: boolean }
        Returns: boolean
      }
      find_by_wechat_subject: {
        Args: { subject: string }
        // v1.5 安全收敛：只返回脱敏号/存在性，绝不返回整行含完整 phone
        Returns: { wechat_subject: string | null; masked_phone: string | null; has_password: boolean | null }[]
      }
      upsert_profile: {
        Args: { patch: Record<string, unknown> }
        Returns: boolean
      }
      my_notifications: { Args: Record<string, never>; Returns: Record<string, unknown>[] }
    }
  }
}
