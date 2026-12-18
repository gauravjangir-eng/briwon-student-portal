
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "academy_events": {
                  Row: {
                    "batch_id": string | null,"capacity": number | null,"created_at": string,"created_by": string | null,"description": string | null,"ends_at": string,"id": string,"kind": string,"location": string | null,"meeting_url": string | null,"published_at": string | null,"registration_deadline": string | null,"registration_required": boolean,"starts_at": string,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"capacity"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at": string,"id"?: string,"kind"?: string,"location"?: string | null,"meeting_url"?: string | null,"published_at"?: string | null,"registration_deadline"?: string | null,"registration_required"?: boolean,"starts_at": string,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string | null,"capacity"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at"?: string,"id"?: string,"kind"?: string,"location"?: string | null,"meeting_url"?: string | null,"published_at"?: string | null,"registration_deadline"?: string | null,"registration_required"?: boolean,"starts_at"?: string,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "academy_events_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "academy_events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"academy_networks": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"label": string,"network": unknown,"provider": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"label": string,"network": unknown,"provider"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"label"?: string,"network"?: unknown,"provider"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "academy_networks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"academy_settings": {
                  Row: {
                    "academy_name": string,"admin_idle_minutes": number,"campus_latitude": number | null,"campus_longitude": number | null,"campus_radius_m": number,"certificate_signatory_name": string,"certificate_signatory_title": string,"checkin_network_mode": string,"checkin_opens_before_min": number,"grade_distinction_pct": number,"grade_merit_pct": number,"grade_pass_pct": number,"id": number,"late_attendance_weight": number,"late_submission_grace_days": number,"late_until_min": number,"late_within_grace_counts": boolean,"low_points_threshold": number,"max_gps_accuracy_m": number,"min_assignment_score_pct": number,"min_attendance_pct": number,"min_capstone_score_pct": number,"min_final_assessment_pct": number,"min_on_time_assignments_pct": number,"points_allow_negative": boolean,"points_goal": number,"points_start_at": string,"present_until_min": number,"require_admin_mfa": boolean,"required_mini_projects": number,"single_device_login": boolean,"support_email": string | null,"timezone": string,"updated_at": string,"updated_by": string | null,"weight_assignments": number,"weight_final_assessment": number,"weight_projects": number
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_name"?: string,"admin_idle_minutes"?: number,"campus_latitude"?: number | null,"campus_longitude"?: number | null,"campus_radius_m"?: number,"certificate_signatory_name"?: string,"certificate_signatory_title"?: string,"checkin_network_mode"?: string,"checkin_opens_before_min"?: number,"grade_distinction_pct"?: number,"grade_merit_pct"?: number,"grade_pass_pct"?: number,"id"?: number,"late_attendance_weight"?: number,"late_submission_grace_days"?: number,"late_until_min"?: number,"late_within_grace_counts"?: boolean,"low_points_threshold"?: number,"max_gps_accuracy_m"?: number,"min_assignment_score_pct"?: number,"min_attendance_pct"?: number,"min_capstone_score_pct"?: number,"min_final_assessment_pct"?: number,"min_on_time_assignments_pct"?: number,"points_allow_negative"?: boolean,"points_goal"?: number,"points_start_at"?: string,"present_until_min"?: number,"require_admin_mfa"?: boolean,"required_mini_projects"?: number,"single_device_login"?: boolean,"support_email"?: string | null,"timezone"?: string,"updated_at"?: string,"updated_by"?: string | null,"weight_assignments"?: number,"weight_final_assessment"?: number,"weight_projects"?: number
                  }
                  Update: {
                    "academy_name"?: string,"admin_idle_minutes"?: number,"campus_latitude"?: number | null,"campus_longitude"?: number | null,"campus_radius_m"?: number,"certificate_signatory_name"?: string,"certificate_signatory_title"?: string,"checkin_network_mode"?: string,"checkin_opens_before_min"?: number,"grade_distinction_pct"?: number,"grade_merit_pct"?: number,"grade_pass_pct"?: number,"id"?: number,"late_attendance_weight"?: number,"late_submission_grace_days"?: number,"late_until_min"?: number,"late_within_grace_counts"?: boolean,"low_points_threshold"?: number,"max_gps_accuracy_m"?: number,"min_assignment_score_pct"?: number,"min_attendance_pct"?: number,"min_capstone_score_pct"?: number,"min_final_assessment_pct"?: number,"min_on_time_assignments_pct"?: number,"points_allow_negative"?: boolean,"points_goal"?: number,"points_start_at"?: string,"present_until_min"?: number,"require_admin_mfa"?: boolean,"required_mini_projects"?: number,"single_device_login"?: boolean,"support_email"?: string | null,"timezone"?: string,"updated_at"?: string,"updated_by"?: string | null,"weight_assignments"?: number,"weight_final_assessment"?: number,"weight_projects"?: number
                  }
                  Relationships: [
                    
                  ]
                },"academy_settings_history": {
                  Row: {
                    "changed_at": string,"changed_by": string | null,"id": number,"settings": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string | null,"id"?: never,"settings": NonNullable<Json>
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string | null,"id"?: never,"settings"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"access_requests": {
                  Row: {
                    "approved_role": string | null,"course_id": string | null,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"email": string,"full_name": string,"id": string,"ip_hash": string | null,"message": string | null,"phone": string,"profile_id": string | null,"requested_role": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_role"?: string | null,"course_id"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"email": string,"full_name": string,"id"?: string,"ip_hash"?: string | null,"message"?: string | null,"phone": string,"profile_id"?: string | null,"requested_role"?: string,"status"?: string
                  }
                  Update: {
                    "approved_role"?: string | null,"course_id"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"email"?: string,"full_name"?: string,"id"?: string,"ip_hash"?: string | null,"message"?: string | null,"phone"?: string,"profile_id"?: string | null,"requested_role"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "access_requests_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_requests_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"account_devices": {
                  Row: {
                    "bound_at": string,"device_hash": string,"label": string,"last_seen_at": string | null,"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bound_at"?: string,"device_hash": string,"label"?: string,"last_seen_at"?: string | null,"profile_id": string
                  }
                  Update: {
                    "bound_at"?: string,"device_hash"?: string,"label"?: string,"last_seen_at"?: string | null,"profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_devices_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"announcement_reads": {
                  Row: {
                    "announcement_id": string,"profile_id": string,"read_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement_id": string,"profile_id": string,"read_at"?: string
                  }
                  Update: {
                    "announcement_id"?: string,"profile_id"?: string,"read_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcement_reads_announcement_id_fkey"
      columns: ["announcement_id"]
isOneToOne: false
      referencedRelation: "announcements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcement_reads_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"announcements": {
                  Row: {
                    "audience": string,"batch_id": string | null,"body": string,"category": string,"created_at": string,"created_by": string | null,"expires_at": string | null,"id": string,"is_pinned": boolean,"notified_at": string | null,"published_at": string,"title": string,"send_announcement_notifications": undefined | null
                  }
                  ComputedFields: "send_announcement_notifications"
                  Insert: {
                    "audience"?: string,"batch_id"?: string | null,"body": string,"category"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string | null,"id"?: string,"is_pinned"?: boolean,"notified_at"?: string | null,"published_at"?: string,"title": string
                  }
                  Update: {
                    "audience"?: string,"batch_id"?: string | null,"body"?: string,"category"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string | null,"id"?: string,"is_pinned"?: boolean,"notified_at"?: string | null,"published_at"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcements_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"app_error_logs": {
                  Row: {
                    "code": string | null,"created_at": string,"id": number,"message": string,"path": string | null,"profile_id": string | null,"source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string | null,"created_at"?: string,"id"?: never,"message": string,"path"?: string | null,"profile_id"?: string | null,"source": string
                  }
                  Update: {
                    "code"?: string | null,"created_at"?: string,"id"?: never,"message"?: string,"path"?: string | null,"profile_id"?: string | null,"source"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "app_error_logs_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"assessment_result_history": {
                  Row: {
                    "assessment_id": string,"feedback": string | null,"graded_by": string | null,"id": number,"recorded_at": string,"result_id": string,"score": number,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assessment_id": string,"feedback"?: string | null,"graded_by"?: string | null,"id"?: never,"recorded_at"?: string,"result_id": string,"score": number,"student_id": string
                  }
                  Update: {
                    "assessment_id"?: string,"feedback"?: string | null,"graded_by"?: string | null,"id"?: never,"recorded_at"?: string,"result_id"?: string,"score"?: number,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessment_result_history_result_id_fkey"
      columns: ["result_id"]
isOneToOne: false
      referencedRelation: "assessment_results"
      referencedColumns: ["id"]
    }
                  ]
                },"assessment_results": {
                  Row: {
                    "assessment_id": string,"feedback": string | null,"graded_at": string,"graded_by": string | null,"id": string,"score": number,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assessment_id": string,"feedback"?: string | null,"graded_at"?: string,"graded_by"?: string | null,"id"?: string,"score": number,"student_id": string
                  }
                  Update: {
                    "assessment_id"?: string,"feedback"?: string | null,"graded_at"?: string,"graded_by"?: string | null,"id"?: string,"score"?: number,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessment_results_assessment_id_fkey"
      columns: ["assessment_id"]
isOneToOne: false
      referencedRelation: "assessments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessment_results_graded_by_fkey"
      columns: ["graded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessment_results_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"assessments": {
                  Row: {
                    "assessment_date": string,"assessment_type": string,"batch_id": string,"created_at": string,"description": string | null,"id": string,"instructions": string | null,"is_final": boolean,"max_marks": number,"pass_pct": number,"status": string,"title": string,"trainer_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assessment_date": string,"assessment_type"?: string,"batch_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"instructions"?: string | null,"is_final"?: boolean,"max_marks": number,"pass_pct"?: number,"status"?: string,"title": string,"trainer_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "assessment_date"?: string,"assessment_type"?: string,"batch_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"instructions"?: string | null,"is_final"?: boolean,"max_marks"?: number,"pass_pct"?: number,"status"?: string,"title"?: string,"trainer_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessments_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessments_trainer_id_fkey"
      columns: ["trainer_id"]
isOneToOne: false
      referencedRelation: "trainers"
      referencedColumns: ["id"]
    }
                  ]
                },"asset_assignments": {
                  Row: {
                    "asset_id": string,"assigned_at": string,"assigned_by": string | null,"batch_id": string | null,"condition_in": string | null,"condition_out": string,"due_back": string | null,"holder_name": string | null,"id": string,"location": string | null,"notes": string | null,"profile_id": string | null,"received_by": string | null,"returned_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"assigned_at"?: string,"assigned_by"?: string | null,"batch_id"?: string | null,"condition_in"?: string | null,"condition_out": string,"due_back"?: string | null,"holder_name"?: string | null,"id"?: string,"location"?: string | null,"notes"?: string | null,"profile_id"?: string | null,"received_by"?: string | null,"returned_at"?: string | null
                  }
                  Update: {
                    "asset_id"?: string,"assigned_at"?: string,"assigned_by"?: string | null,"batch_id"?: string | null,"condition_in"?: string | null,"condition_out"?: string,"due_back"?: string | null,"holder_name"?: string | null,"id"?: string,"location"?: string | null,"notes"?: string | null,"profile_id"?: string | null,"received_by"?: string | null,"returned_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "asset_assignments_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_assignments_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_assignments_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_assignments_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_assignments_received_by_fkey"
      columns: ["received_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"asset_maintenance": {
                  Row: {
                    "asset_id": string,"cost": number | null,"id": string,"issue": string,"opened_at": string,"opened_by": string | null,"resolution": string | null,"resolved_at": string | null,"status": string,"vendor": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_id": string,"cost"?: number | null,"id"?: string,"issue": string,"opened_at"?: string,"opened_by"?: string | null,"resolution"?: string | null,"resolved_at"?: string | null,"status"?: string,"vendor"?: string | null
                  }
                  Update: {
                    "asset_id"?: string,"cost"?: number | null,"id"?: string,"issue"?: string,"opened_at"?: string,"opened_by"?: string | null,"resolution"?: string | null,"resolved_at"?: string | null,"status"?: string,"vendor"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "asset_maintenance_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_maintenance_opened_by_fkey"
      columns: ["opened_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"assets": {
                  Row: {
                    "asset_tag": string | null,"brand_model": string | null,"category": string,"condition": string,"created_at": string,"created_by": string | null,"id": string,"invoice_ref": string | null,"location": string | null,"name": string,"notes": string | null,"purchase_date": string | null,"purchase_price": number | null,"serial_number": string | null,"status": string,"supplier": string | null,"updated_at": string,"warranty_until": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "asset_tag"?: string | null,"brand_model"?: string | null,"category": string,"condition"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"invoice_ref"?: string | null,"location"?: string | null,"name": string,"notes"?: string | null,"purchase_date"?: string | null,"purchase_price"?: number | null,"serial_number"?: string | null,"status"?: string,"supplier"?: string | null,"updated_at"?: string,"warranty_until"?: string | null
                  }
                  Update: {
                    "asset_tag"?: string | null,"brand_model"?: string | null,"category"?: string,"condition"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"invoice_ref"?: string | null,"location"?: string | null,"name"?: string,"notes"?: string | null,"purchase_date"?: string | null,"purchase_price"?: number | null,"serial_number"?: string | null,"status"?: string,"supplier"?: string | null,"updated_at"?: string,"warranty_until"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "assets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"assignments": {
                  Row: {
                    "assigned_on": string,"attachment_paths": (string)[],"batch_id": string,"course_id": string,"created_at": string,"created_by": string | null,"deadline": string,"description": string | null,"id": string,"instructions": string | null,"is_required": boolean,"late_policy": string,"max_marks": number,"module_id": string | null,"status": string,"submission_types": (string)[],"title": string,"updated_at": string,"assignment_final_deadline": string | null
                  }
                  ComputedFields: "assignment_final_deadline"
                  Insert: {
                    "assigned_on"?: string,"attachment_paths"?: (string)[],"batch_id": string,"course_id": string,"created_at"?: string,"created_by"?: string | null,"deadline": string,"description"?: string | null,"id"?: string,"instructions"?: string | null,"is_required"?: boolean,"late_policy"?: string,"max_marks"?: number,"module_id"?: string | null,"status"?: string,"submission_types"?: (string)[],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_on"?: string,"attachment_paths"?: (string)[],"batch_id"?: string,"course_id"?: string,"created_at"?: string,"created_by"?: string | null,"deadline"?: string,"description"?: string | null,"id"?: string,"instructions"?: string | null,"is_required"?: boolean,"late_policy"?: string,"max_marks"?: number,"module_id"?: string | null,"status"?: string,"submission_types"?: (string)[],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignments_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    }
                  ]
                },"assistant_kb_entries": {
                  Row: {
                    "answer": string,"audience": string,"created_at": string,"id": string,"is_active": boolean,"keywords": (string)[],"slug": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answer": string,"audience"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"keywords"?: (string)[],"slug": string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "answer"?: string,"audience"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"keywords"?: (string)[],"slug"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_kb_entries_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance": {
                  Row: {
                    "accuracy_m": number | null,"check_in_at": string | null,"client_ip": unknown,"created_at": string,"distance_m": number | null,"id": string,"latitude": number | null,"longitude": number | null,"marked_by": string | null,"session_id": string,"source": string,"status": string,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accuracy_m"?: number | null,"check_in_at"?: string | null,"client_ip"?: unknown,"created_at"?: string,"distance_m"?: number | null,"id"?: string,"latitude"?: number | null,"longitude"?: number | null,"marked_by"?: string | null,"session_id": string,"source": string,"status": string,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "accuracy_m"?: number | null,"check_in_at"?: string | null,"client_ip"?: unknown,"created_at"?: string,"distance_m"?: number | null,"id"?: string,"latitude"?: number | null,"longitude"?: number | null,"marked_by"?: string | null,"session_id"?: string,"source"?: string,"status"?: string,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_marked_by_fkey"
      columns: ["marked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "class_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance_correction_requests": {
                  Row: {
                    "created_at": string,"id": string,"reason": string,"requested_by": string,"requested_status": string,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"session_id": string,"status": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"reason": string,"requested_by": string,"requested_status": string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"session_id": string,"status"?: string,"student_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"reason"?: string,"requested_by"?: string,"requested_status"?: string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"session_id"?: string,"status"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_correction_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_correction_requests_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_correction_requests_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "class_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_correction_requests_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance_history": {
                  Row: {
                    "attendance_id": string,"changed_at": string,"changed_by": string | null,"id": number,"new_status": string,"old_status": string | null,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attendance_id": string,"changed_at"?: string,"changed_by"?: string | null,"id"?: never,"new_status": string,"old_status"?: string | null,"reason"?: string | null
                  }
                  Update: {
                    "attendance_id"?: string,"changed_at"?: string,"changed_by"?: string | null,"id"?: never,"new_status"?: string,"old_status"?: string | null,"reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_history_attendance_id_fkey"
      columns: ["attendance_id"]
isOneToOne: false
      referencedRelation: "attendance"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"details": NonNullable<Json>,"entity": string,"entity_id": string | null,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"entity": string,"entity_id"?: string | null,"id"?: never
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"details"?: NonNullable<Json>,"entity"?: string,"entity_id"?: string | null,"id"?: never
                  }
                  Relationships: [
                    
                  ]
                },"badges": {
                  Row: {
                    "criteria": string,"description": string,"enabled": boolean,"key": string,"name": string,"sort_order": number,"threshold": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "criteria": string,"description": string,"enabled"?: boolean,"key": string,"name": string,"sort_order"?: number,"threshold": number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "criteria"?: string,"description"?: string,"enabled"?: boolean,"key"?: string,"name"?: string,"sort_order"?: number,"threshold"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "badges_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"batch_trainers": {
                  Row: {
                    "assigned_at": string,"batch_id": string,"is_primary": boolean,"trainer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_at"?: string,"batch_id": string,"is_primary"?: boolean,"trainer_id": string
                  }
                  Update: {
                    "assigned_at"?: string,"batch_id"?: string,"is_primary"?: boolean,"trainer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "batch_trainers_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "batch_trainers_trainer_id_fkey"
      columns: ["trainer_id"]
isOneToOne: false
      referencedRelation: "trainers"
      referencedColumns: ["id"]
    }
                  ]
                },"batches": {
                  Row: {
                    "capacity": number,"class_end_time": string,"class_start_time": string,"code": string,"course_id": string,"created_at": string,"end_date": string,"id": string,"location": string | null,"name": string,"schedule_days": (number)[],"start_date": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity"?: number,"class_end_time"?: string,"class_start_time"?: string,"code": string,"course_id": string,"created_at"?: string,"end_date": string,"id"?: string,"location"?: string | null,"name": string,"schedule_days"?: (number)[],"start_date": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "capacity"?: number,"class_end_time"?: string,"class_start_time"?: string,"code"?: string,"course_id"?: string,"created_at"?: string,"end_date"?: string,"id"?: string,"location"?: string | null,"name"?: string,"schedule_days"?: (number)[],"start_date"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "batches_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"certificate_decisions": {
                  Row: {
                    "decided_at": string,"decided_by": string | null,"decision": string,"enrollment_id": string,"id": string,"reason": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "decided_at"?: string,"decided_by"?: string | null,"decision": string,"enrollment_id": string,"id"?: string,"reason": string,"student_id": string
                  }
                  Update: {
                    "decided_at"?: string,"decided_by"?: string | null,"decision"?: string,"enrollment_id"?: string,"id"?: string,"reason"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificate_decisions_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificate_decisions_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificate_decisions_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"certificate_events": {
                  Row: {
                    "actor_id": string | null,"certificate_id": string,"event": string,"id": number,"reason": string | null,"recorded_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"certificate_id": string,"event": string,"id"?: never,"reason"?: string | null,"recorded_at"?: string
                  }
                  Update: {
                    "actor_id"?: string | null,"certificate_id"?: string,"event"?: string,"id"?: never,"reason"?: string | null,"recorded_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificate_events_certificate_id_fkey"
      columns: ["certificate_id"]
isOneToOne: false
      referencedRelation: "certificates"
      referencedColumns: ["id"]
    }
                  ]
                },"certificate_verification_attempts": {
                  Row: {
                    "certificate_number": string,"created_at": string,"id": number,"ip_hash": string,"success": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "certificate_number": string,"created_at"?: string,"id"?: never,"ip_hash": string,"success": boolean
                  }
                  Update: {
                    "certificate_number"?: string,"created_at"?: string,"id"?: never,"ip_hash"?: string,"success"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"certificates": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"certificate_number": string | null,"completion_date": string | null,"course_id": string,"created_at": string,"eligibility_snapshot": NonNullable<Json>,"enrollment_id": string,"grade": string | null,"id": string,"overall_pct": number | null,"requested_by": string | null,"revoked_at": string | null,"revoked_by": string | null,"revoked_reason": string | null,"signatory_name": string | null,"signatory_title": string | null,"status": string,"student_id": string,"updated_at": string,"verification_token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"certificate_number"?: string | null,"completion_date"?: string | null,"course_id": string,"created_at"?: string,"eligibility_snapshot"?: NonNullable<Json>,"enrollment_id": string,"grade"?: string | null,"id"?: string,"overall_pct"?: number | null,"requested_by"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"revoked_reason"?: string | null,"signatory_name"?: string | null,"signatory_title"?: string | null,"status"?: string,"student_id": string,"updated_at"?: string,"verification_token"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"certificate_number"?: string | null,"completion_date"?: string | null,"course_id"?: string,"created_at"?: string,"eligibility_snapshot"?: NonNullable<Json>,"enrollment_id"?: string,"grade"?: string | null,"id"?: string,"overall_pct"?: number | null,"requested_by"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"revoked_reason"?: string | null,"signatory_name"?: string | null,"signatory_title"?: string | null,"status"?: string,"student_id"?: string,"updated_at"?: string,"verification_token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificates_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: true
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_revoked_by_fkey"
      columns: ["revoked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "certificates_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"check_in_attempts": {
                  Row: {
                    "accuracy_m": number | null,"attempted_at": string,"client_ip": unknown,"distance_m": number | null,"id": number,"result": string,"session_id": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accuracy_m"?: number | null,"attempted_at"?: string,"client_ip"?: unknown,"distance_m"?: number | null,"id"?: never,"result": string,"session_id": string,"student_id": string
                  }
                  Update: {
                    "accuracy_m"?: number | null,"attempted_at"?: string,"client_ip"?: unknown,"distance_m"?: number | null,"id"?: never,"result"?: string,"session_id"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "check_in_attempts_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "class_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "check_in_attempts_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"class_sessions": {
                  Row: {
                    "batch_id": string,"cancel_reason": string | null,"created_at": string,"ends_at": string,"id": string,"location": string | null,"meeting_url": string | null,"module_id": string | null,"notes": string | null,"points_finalized_at": string | null,"reminder_sent_at": string | null,"reschedule_reason": string | null,"starts_at": string,"status": string,"title": string,"trainer_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"cancel_reason"?: string | null,"created_at"?: string,"ends_at": string,"id"?: string,"location"?: string | null,"meeting_url"?: string | null,"module_id"?: string | null,"notes"?: string | null,"points_finalized_at"?: string | null,"reminder_sent_at"?: string | null,"reschedule_reason"?: string | null,"starts_at": string,"status"?: string,"title": string,"trainer_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string,"cancel_reason"?: string | null,"created_at"?: string,"ends_at"?: string,"id"?: string,"location"?: string | null,"meeting_url"?: string | null,"module_id"?: string | null,"notes"?: string | null,"points_finalized_at"?: string | null,"reminder_sent_at"?: string | null,"reschedule_reason"?: string | null,"starts_at"?: string,"status"?: string,"title"?: string,"trainer_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_sessions_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_sessions_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_sessions_trainer_id_fkey"
      columns: ["trainer_id"]
isOneToOne: false
      referencedRelation: "trainers"
      referencedColumns: ["id"]
    }
                  ]
                },"courses": {
                  Row: {
                    "code": string,"created_at": string,"description": string | null,"duration_weeks": number,"fee_amount": number,"id": string,"learning_objectives": (string)[],"name": string,"requirements": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"description"?: string | null,"duration_weeks": number,"fee_amount"?: number,"id"?: string,"learning_objectives"?: (string)[],"name": string,"requirements"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"description"?: string | null,"duration_weeks"?: number,"fee_amount"?: number,"id"?: string,"learning_objectives"?: (string)[],"name"?: string,"requirements"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"device_requests": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"device_hash": string,"id": string,"label": string,"profile_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"device_hash": string,"id"?: string,"label"?: string,"profile_id": string,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"device_hash"?: string,"id"?: string,"label"?: string,"profile_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "device_requests_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"enrollments": {
                  Row: {
                    "batch_id": string,"course_id": string,"created_at": string,"created_by": string | null,"ended_on": string | null,"enrolled_on": string,"id": string,"notes": string | null,"status": string,"student_id": string,"transferred_from": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"course_id": string,"created_at"?: string,"created_by"?: string | null,"ended_on"?: string | null,"enrolled_on"?: string,"id"?: string,"notes"?: string | null,"status"?: string,"student_id": string,"transferred_from"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string,"course_id"?: string,"created_at"?: string,"created_by"?: string | null,"ended_on"?: string | null,"enrolled_on"?: string,"id"?: string,"notes"?: string | null,"status"?: string,"student_id"?: string,"transferred_from"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "enrollments_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "enrollments_transferred_from_fkey"
      columns: ["transferred_from"]
isOneToOne: false
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    }
                  ]
                },"event_registrations": {
                  Row: {
                    "cancelled_at": string | null,"event_id": string,"profile_id": string,"registered_at": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_at"?: string | null,"event_id": string,"profile_id": string,"registered_at"?: string,"status"?: string
                  }
                  Update: {
                    "cancelled_at"?: string | null,"event_id"?: string,"profile_id"?: string,"registered_at"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_registrations_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "academy_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_registrations_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"exam_answers": {
                  Row: {
                    "answer_text": string | null,"attempt_id": string,"auto_marks": number | null,"awarded_marks": number | null,"graded_at": string | null,"graded_by": string | null,"grader_feedback": string | null,"question_id": string,"saved_at": string,"selected_options": (number)[] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_text"?: string | null,"attempt_id": string,"auto_marks"?: number | null,"awarded_marks"?: number | null,"graded_at"?: string | null,"graded_by"?: string | null,"grader_feedback"?: string | null,"question_id": string,"saved_at"?: string,"selected_options"?: (number)[] | null
                  }
                  Update: {
                    "answer_text"?: string | null,"attempt_id"?: string,"auto_marks"?: number | null,"awarded_marks"?: number | null,"graded_at"?: string | null,"graded_by"?: string | null,"grader_feedback"?: string | null,"question_id"?: string,"saved_at"?: string,"selected_options"?: (number)[] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_answers_attempt_id_fkey"
      columns: ["attempt_id"]
isOneToOne: false
      referencedRelation: "exam_attempts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exam_answers_graded_by_fkey"
      columns: ["graded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exam_answers_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "exam_questions_bank"
      referencedColumns: ["id"]
    }
                  ]
                },"exam_attempts": {
                  Row: {
                    "attempt_no": number,"auto_submitted": boolean,"deadline_at": string,"descriptive_score": number | null,"evaluated_at": string | null,"evaluated_by": string | null,"exam_id": string,"feedback": string | null,"id": string,"max_score": number | null,"mcq_score": number | null,"question_order": (string)[],"started_at": string,"status": string,"student_id": string,"submitted_at": string | null,"total_score": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt_no": number,"auto_submitted"?: boolean,"deadline_at": string,"descriptive_score"?: number | null,"evaluated_at"?: string | null,"evaluated_by"?: string | null,"exam_id": string,"feedback"?: string | null,"id"?: string,"max_score"?: number | null,"mcq_score"?: number | null,"question_order"?: (string)[],"started_at"?: string,"status"?: string,"student_id": string,"submitted_at"?: string | null,"total_score"?: number | null
                  }
                  Update: {
                    "attempt_no"?: number,"auto_submitted"?: boolean,"deadline_at"?: string,"descriptive_score"?: number | null,"evaluated_at"?: string | null,"evaluated_by"?: string | null,"exam_id"?: string,"feedback"?: string | null,"id"?: string,"max_score"?: number | null,"mcq_score"?: number | null,"question_order"?: (string)[],"started_at"?: string,"status"?: string,"student_id"?: string,"submitted_at"?: string | null,"total_score"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_attempts_evaluated_by_fkey"
      columns: ["evaluated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exam_attempts_exam_id_fkey"
      columns: ["exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exam_attempts_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"exam_paper": {
                  Row: {
                    "exam_id": string,"marks": number,"position": number,"question_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "exam_id": string,"marks": number,"position"?: number,"question_id": string
                  }
                  Update: {
                    "exam_id"?: string,"marks"?: number,"position"?: number,"question_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_paper_exam_id_fkey"
      columns: ["exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exam_paper_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "exam_questions_bank"
      referencedColumns: ["id"]
    }
                  ]
                },"exam_questions_bank": {
                  Row: {
                    "correct_options": (number)[] | null,"course_id": string,"created_at": string,"created_by": string | null,"explanation": string | null,"id": string,"kind": string,"marks": number,"module_id": string | null,"options": Json | null,"prompt": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "correct_options"?: (number)[] | null,"course_id": string,"created_at"?: string,"created_by"?: string | null,"explanation"?: string | null,"id"?: string,"kind": string,"marks"?: number,"module_id"?: string | null,"options"?: Json | null,"prompt": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "correct_options"?: (number)[] | null,"course_id"?: string,"created_at"?: string,"created_by"?: string | null,"explanation"?: string | null,"id"?: string,"kind"?: string,"marks"?: number,"module_id"?: string | null,"options"?: Json | null,"prompt"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exam_questions_bank_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exam_questions_bank_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exam_questions_bank_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    }
                  ]
                },"exams": {
                  Row: {
                    "batch_id": string,"closes_at": string,"created_at": string,"created_by": string | null,"duration_min": number,"id": string,"instructions": string | null,"max_attempts": number,"module_id": string | null,"opens_at": string,"pass_pct": number,"results_mode": string,"results_released_at": string | null,"shuffle_questions": boolean,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"closes_at": string,"created_at"?: string,"created_by"?: string | null,"duration_min": number,"id"?: string,"instructions"?: string | null,"max_attempts"?: number,"module_id"?: string | null,"opens_at": string,"pass_pct"?: number,"results_mode"?: string,"results_released_at"?: string | null,"shuffle_questions"?: boolean,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string,"closes_at"?: string,"created_at"?: string,"created_by"?: string | null,"duration_min"?: number,"id"?: string,"instructions"?: string | null,"max_attempts"?: number,"module_id"?: string | null,"opens_at"?: string,"pass_pct"?: number,"results_mode"?: string,"results_released_at"?: string | null,"shuffle_questions"?: boolean,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exams_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exams_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exams_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    }
                  ]
                },"fee_installments": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string | null,"due_date": string,"fee_id": string,"id": string,"label": string | null,"notes": string | null,"position": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string | null,"due_date": string,"fee_id": string,"id"?: string,"label"?: string | null,"notes"?: string | null,"position": number,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string | null,"due_date"?: string,"fee_id"?: string,"id"?: string,"label"?: string | null,"notes"?: string | null,"position"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fee_installments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fee_installments_fee_id_fkey"
      columns: ["fee_id"]
isOneToOne: false
      referencedRelation: "fees"
      referencedColumns: ["id"]
    }
                  ]
                },"fee_waiver_history": {
                  Row: {
                    "actor_id": string | null,"fee_id": string,"id": number,"previous_amount": number,"reason": string | null,"recorded_at": string,"waived_amount": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"fee_id": string,"id"?: never,"previous_amount": number,"reason"?: string | null,"recorded_at"?: string,"waived_amount": number
                  }
                  Update: {
                    "actor_id"?: string | null,"fee_id"?: string,"id"?: never,"previous_amount"?: number,"reason"?: string | null,"recorded_at"?: string,"waived_amount"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "fee_waiver_history_fee_id_fkey"
      columns: ["fee_id"]
isOneToOne: false
      referencedRelation: "fees"
      referencedColumns: ["id"]
    }
                  ]
                },"fees": {
                  Row: {
                    "amount_paid": number,"created_at": string,"due_date": string | null,"enrollment_id": string,"id": string,"status": string,"student_id": string,"total_amount": number,"updated_at": string,"waived_amount": number,"waived_at": string | null,"waived_by": string | null,"waiver_document_path": string | null,"waiver_reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paid"?: number,"created_at"?: string,"due_date"?: string | null,"enrollment_id": string,"id"?: string,"status"?: string,"student_id": string,"total_amount": number,"updated_at"?: string,"waived_amount"?: number,"waived_at"?: string | null,"waived_by"?: string | null,"waiver_document_path"?: string | null,"waiver_reason"?: string | null
                  }
                  Update: {
                    "amount_paid"?: number,"created_at"?: string,"due_date"?: string | null,"enrollment_id"?: string,"id"?: string,"status"?: string,"student_id"?: string,"total_amount"?: number,"updated_at"?: string,"waived_amount"?: number,"waived_at"?: string | null,"waived_by"?: string | null,"waiver_document_path"?: string | null,"waiver_reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "fees_enrollment_id_fkey"
      columns: ["enrollment_id"]
isOneToOne: true
      referencedRelation: "enrollments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fees_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fees_waived_by_fkey"
      columns: ["waived_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"gamification_prefs": {
                  Row: {
                    "show_on_leaderboard": boolean,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "show_on_leaderboard"?: boolean,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "show_on_leaderboard"?: boolean,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gamification_prefs_student_id_fkey"
      columns: ["student_id"]
isOneToOne: true
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"holidays": {
                  Row: {
                    "batch_id": string | null,"created_at": string,"created_by": string | null,"holiday_date": string,"id": string,"name": string,"notes": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"holiday_date": string,"id"?: string,"name": string,"notes"?: string | null
                  }
                  Update: {
                    "batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"holiday_date"?: string,"id"?: string,"name"?: string,"notes"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "holidays_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "holidays_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"id_counters": {
                  Row: {
                    "last_value": number,"scope": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "last_value"?: number,"scope": string,"year": number
                  }
                  Update: {
                    "last_value"?: number,"scope"?: string,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"internship_reports": {
                  Row: {
                    "file_path": string | null,"hours_worked": number | null,"id": string,"internship_id": string,"mentor_comment": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"submitted_at": string,"summary": string,"week_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "file_path"?: string | null,"hours_worked"?: number | null,"id"?: string,"internship_id": string,"mentor_comment"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"submitted_at"?: string,"summary": string,"week_number": number
                  }
                  Update: {
                    "file_path"?: string | null,"hours_worked"?: number | null,"id"?: string,"internship_id"?: string,"mentor_comment"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"submitted_at"?: string,"summary"?: string,"week_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "internship_reports_internship_id_fkey"
      columns: ["internship_id"]
isOneToOne: false
      referencedRelation: "internships"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "internship_reports_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"internship_tasks": {
                  Row: {
                    "created_at": string,"description": string | null,"due_date": string | null,"id": string,"internship_id": string,"status": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"due_date"?: string | null,"id"?: string,"internship_id": string,"status"?: string,"title": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"due_date"?: string | null,"id"?: string,"internship_id"?: string,"status"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "internship_tasks_internship_id_fkey"
      columns: ["internship_id"]
isOneToOne: false
      referencedRelation: "internships"
      referencedColumns: ["id"]
    }
                  ]
                },"internship_updates": {
                  Row: {
                    "changed_at": string,"changed_by": string | null,"completion_status": string | null,"feedback": string | null,"final_score": number | null,"id": number,"internship_id": string,"progress_pct": number | null,"status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string | null,"completion_status"?: string | null,"feedback"?: string | null,"final_score"?: number | null,"id"?: never,"internship_id": string,"progress_pct"?: number | null,"status"?: string | null
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string | null,"completion_status"?: string | null,"feedback"?: string | null,"final_score"?: number | null,"id"?: never,"internship_id"?: string,"progress_pct"?: number | null,"status"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "internship_updates_internship_id_fkey"
      columns: ["internship_id"]
isOneToOne: false
      referencedRelation: "internships"
      referencedColumns: ["id"]
    }
                  ]
                },"internships": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"completion_status": string,"created_at": string,"end_date": string | null,"evaluated_at": string | null,"evaluated_by": string | null,"feedback": string | null,"final_evaluation": string | null,"final_score": number | null,"id": string,"mentor_id": string | null,"organization": string | null,"progress_pct": number,"start_date": string,"status": string,"student_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"completion_status"?: string,"created_at"?: string,"end_date"?: string | null,"evaluated_at"?: string | null,"evaluated_by"?: string | null,"feedback"?: string | null,"final_evaluation"?: string | null,"final_score"?: number | null,"id"?: string,"mentor_id"?: string | null,"organization"?: string | null,"progress_pct"?: number,"start_date": string,"status"?: string,"student_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"completion_status"?: string,"created_at"?: string,"end_date"?: string | null,"evaluated_at"?: string | null,"evaluated_by"?: string | null,"feedback"?: string | null,"final_evaluation"?: string | null,"final_score"?: number | null,"id"?: string,"mentor_id"?: string | null,"organization"?: string | null,"progress_pct"?: number,"start_date"?: string,"status"?: string,"student_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "internships_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "internships_evaluated_by_fkey"
      columns: ["evaluated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "internships_mentor_id_fkey"
      columns: ["mentor_id"]
isOneToOne: false
      referencedRelation: "trainers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "internships_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_activities": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"id": string,"kind": string,"lead_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"lead_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"lead_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_activities_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_activities_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "city": string | null,"converted_at": string | null,"course_id": string | null,"created_at": string,"created_by": string | null,"email": string | null,"full_name": string,"id": string,"lost_reason": string | null,"next_follow_up": string | null,"notes": string | null,"phone": string,"source": string,"status": string,"student_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string | null,"converted_at"?: string | null,"course_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"full_name": string,"id"?: string,"lost_reason"?: string | null,"next_follow_up"?: string | null,"notes"?: string | null,"phone": string,"source"?: string,"status"?: string,"student_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "city"?: string | null,"converted_at"?: string | null,"course_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"full_name"?: string,"id"?: string,"lost_reason"?: string | null,"next_follow_up"?: string | null,"notes"?: string | null,"phone"?: string,"source"?: string,"status"?: string,"student_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "leads_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_student_id_fkey"
      columns: ["student_id"]
isOneToOne: true
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"leave_requests": {
                  Row: {
                    "created_at": string,"end_date": string,"id": string,"reason": string,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"start_date": string,"status": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"end_date": string,"id"?: string,"reason": string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"start_date": string,"status"?: string,"student_id": string
                  }
                  Update: {
                    "created_at"?: string,"end_date"?: string,"id"?: string,"reason"?: string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"start_date"?: string,"status"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "leave_requests_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_requests_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"lesson_progress": {
                  Row: {
                    "completed_at": string,"lesson_id": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string,"lesson_id": string,"student_id": string
                  }
                  Update: {
                    "completed_at"?: string,"lesson_id"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_progress_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lesson_progress_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"lessons": {
                  Row: {
                    "content": string | null,"created_at": string,"created_by": string | null,"duration_minutes": number | null,"id": string,"module_id": string,"position": number,"published_at": string | null,"resource_url": string | null,"status": string,"summary": string | null,"title": string,"updated_at": string,"video_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: string | null,"created_at"?: string,"created_by"?: string | null,"duration_minutes"?: number | null,"id"?: string,"module_id": string,"position": number,"published_at"?: string | null,"resource_url"?: string | null,"status"?: string,"summary"?: string | null,"title": string,"updated_at"?: string,"video_url"?: string | null
                  }
                  Update: {
                    "content"?: string | null,"created_at"?: string,"created_by"?: string | null,"duration_minutes"?: number | null,"id"?: string,"module_id"?: string,"position"?: number,"published_at"?: string | null,"resource_url"?: string | null,"status"?: string,"summary"?: string | null,"title"?: string,"updated_at"?: string,"video_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lessons_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lessons_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    }
                  ]
                },"library_downloads": {
                  Row: {
                    "created_at": string,"id": number,"item_id": string,"profile_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"item_id": string,"profile_id": string,"version": number
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"item_id"?: string,"profile_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_downloads_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "library_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_downloads_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"library_item_versions": {
                  Row: {
                    "change_note": string | null,"created_at": string,"file_name": string | null,"file_path": string,"file_size": number | null,"id": string,"item_id": string,"mime_type": string | null,"uploaded_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "change_note"?: string | null,"created_at"?: string,"file_name"?: string | null,"file_path": string,"file_size"?: number | null,"id"?: string,"item_id": string,"mime_type"?: string | null,"uploaded_by"?: string | null,"version": number
                  }
                  Update: {
                    "change_note"?: string | null,"created_at"?: string,"file_name"?: string | null,"file_path"?: string,"file_size"?: number | null,"id"?: string,"item_id"?: string,"mime_type"?: string | null,"uploaded_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_item_versions_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "library_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_item_versions_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"library_items": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"batch_id": string | null,"category": string,"course_id": string | null,"created_at": string,"description": string | null,"download_count": number,"file_name": string | null,"file_path": string | null,"file_size": number | null,"id": string,"mime_type": string | null,"module_id": string | null,"published_at": string | null,"review_note": string | null,"source": string,"status": string,"tags": (string)[],"title": string,"updated_at": string,"uploaded_by": string | null,"uploaded_by_name": string | null,"url": string | null,"version": number,"can_edit_library_item": boolean | null,"can_see_library_item": boolean | null
                  }
                  ComputedFields: "can_edit_library_item" | "can_see_library_item"
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"batch_id"?: string | null,"category"?: string,"course_id"?: string | null,"created_at"?: string,"description"?: string | null,"download_count"?: number,"file_name"?: string | null,"file_path"?: string | null,"file_size"?: number | null,"id"?: string,"mime_type"?: string | null,"module_id"?: string | null,"published_at"?: string | null,"review_note"?: string | null,"source": string,"status"?: string,"tags"?: (string)[],"title": string,"updated_at"?: string,"uploaded_by"?: string | null,"uploaded_by_name"?: string | null,"url"?: string | null,"version"?: number
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"batch_id"?: string | null,"category"?: string,"course_id"?: string | null,"created_at"?: string,"description"?: string | null,"download_count"?: number,"file_name"?: string | null,"file_path"?: string | null,"file_size"?: number | null,"id"?: string,"mime_type"?: string | null,"module_id"?: string | null,"published_at"?: string | null,"review_note"?: string | null,"source"?: string,"status"?: string,"tags"?: (string)[],"title"?: string,"updated_at"?: string,"uploaded_by"?: string | null,"uploaded_by_name"?: string | null,"url"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_items_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_items_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_items_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_items_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_items_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"mock_interviews": {
                  Row: {
                    "conducted_by": string,"created_at": string,"feedback": string,"held_on": string,"id": string,"improvements": string | null,"kind": string,"score": number | null,"strengths": string | null,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conducted_by": string,"created_at"?: string,"feedback": string,"held_on": string,"id"?: string,"improvements"?: string | null,"kind": string,"score"?: number | null,"strengths"?: string | null,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "conducted_by"?: string,"created_at"?: string,"feedback"?: string,"held_on"?: string,"id"?: string,"improvements"?: string | null,"kind"?: string,"score"?: number | null,"strengths"?: string | null,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "mock_interviews_conducted_by_fkey"
      columns: ["conducted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mock_interviews_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"module_resources": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"kind": string,"module_id": string,"title": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"module_id": string,"title": string,"url": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"module_id"?: string,"title"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "module_resources_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "module_resources_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    }
                  ]
                },"modules": {
                  Row: {
                    "course_id": string,"created_at": string,"description": string | null,"id": string,"position": number,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "course_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"position": number,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "course_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"position"?: number,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "modules_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"id": string,"link": string | null,"read_at": string | null,"recipient_id": string,"title": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"link"?: string | null,"read_at"?: string | null,"recipient_id": string,"title": string,"type": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"link"?: string | null,"read_at"?: string | null,"recipient_id"?: string,"title"?: string,"type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_records": {
                  Row: {
                    "amount": number,"created_at": string,"fee_id": string,"id": string,"is_void": boolean,"method": string,"notes": string | null,"paid_on": string,"receipt_number": string | null,"recorded_by": string | null,"reference_number": string | null,"void_reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"fee_id": string,"id"?: string,"is_void"?: boolean,"method": string,"notes"?: string | null,"paid_on"?: string,"receipt_number"?: string | null,"recorded_by"?: string | null,"reference_number"?: string | null,"void_reason"?: string | null
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"fee_id"?: string,"id"?: string,"is_void"?: boolean,"method"?: string,"notes"?: string | null,"paid_on"?: string,"receipt_number"?: string | null,"recorded_by"?: string | null,"reference_number"?: string | null,"void_reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_records_fee_id_fkey"
      columns: ["fee_id"]
isOneToOne: false
      referencedRelation: "fees"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_records_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"placement_interviews": {
                  Row: {
                    "created_at": string,"feedback": string | null,"id": string,"placement_id": string,"round_name": string,"round_number": number,"scheduled_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"feedback"?: string | null,"id"?: string,"placement_id": string,"round_name": string,"round_number"?: number,"scheduled_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"feedback"?: string | null,"id"?: string,"placement_id"?: string,"round_name"?: string,"round_number"?: number,"scheduled_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "placement_interviews_placement_id_fkey"
      columns: ["placement_id"]
isOneToOne: false
      referencedRelation: "placements"
      referencedColumns: ["id"]
    }
                  ]
                },"placements": {
                  Row: {
                    "applied_on": string | null,"company": string,"created_at": string,"created_by": string | null,"id": string,"job_role": string,"notes": string | null,"offer_details": string | null,"offer_status": string,"outcome": string | null,"status": string,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_on"?: string | null,"company": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"job_role": string,"notes"?: string | null,"offer_details"?: string | null,"offer_status"?: string,"outcome"?: string | null,"status"?: string,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "applied_on"?: string | null,"company"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"job_role"?: string,"notes"?: string | null,"offer_details"?: string | null,"offer_status"?: string,"outcome"?: string | null,"status"?: string,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "placements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "placements_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"points_requests": {
                  Row: {
                    "created_at": string,"id": string,"points": number,"reason": string,"requested_by": string,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"student_id": string,"transaction_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"points": number,"reason": string,"requested_by": string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"student_id": string,"transaction_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"points"?: number,"reason"?: string,"requested_by"?: string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"student_id"?: string,"transaction_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "points_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "points_requests_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "points_requests_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "points_requests_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "points_transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"points_rules": {
                  Row: {
                    "description": string | null,"enabled": boolean,"key": string,"label": string,"points": number,"sort_order": number,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"enabled"?: boolean,"key": string,"label": string,"points": number,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "description"?: string | null,"enabled"?: boolean,"key"?: string,"label"?: string,"points"?: number,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "points_rules_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"points_rules_history": {
                  Row: {
                    "changed_at": string,"changed_by": string | null,"enabled": boolean,"id": number,"key": string,"points": number,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string | null,"enabled": boolean,"id"?: never,"key": string,"points": number,"version": number
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string | null,"enabled"?: boolean,"id"?: never,"key"?: string,"points"?: number,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "points_rules_history_key_fkey"
      columns: ["key"]
isOneToOne: false
      referencedRelation: "points_rules"
      referencedColumns: ["key"]
    }
                  ]
                },"points_transactions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"kind": string,"points": number,"reason": string,"requested_points": number,"reversed_at": string | null,"reverses_id": string | null,"rule_key": string | null,"rule_version": number | null,"source_id": string,"source_type": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"points": number,"reason": string,"requested_points": number,"reversed_at"?: string | null,"reverses_id"?: string | null,"rule_key"?: string | null,"rule_version"?: number | null,"source_id": string,"source_type": string,"student_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"points"?: number,"reason"?: string,"requested_points"?: number,"reversed_at"?: string | null,"reverses_id"?: string | null,"rule_key"?: string | null,"rule_version"?: number | null,"source_id"?: string,"source_type"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "points_transactions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "points_transactions_reverses_id_fkey"
      columns: ["reverses_id"]
isOneToOne: true
      referencedRelation: "points_transactions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "points_transactions_rule_key_fkey"
      columns: ["rule_key"]
isOneToOne: false
      referencedRelation: "points_rules"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "points_transactions_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"portfolio_items": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"is_visible": boolean,"link": string | null,"project_submission_id": string | null,"sort_order": number,"student_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_visible"?: boolean,"link"?: string | null,"project_submission_id"?: string | null,"sort_order"?: number,"student_id": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_visible"?: boolean,"link"?: string | null,"project_submission_id"?: string | null,"sort_order"?: number,"student_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "portfolio_items_project_submission_id_fkey"
      columns: ["project_submission_id"]
isOneToOne: false
      referencedRelation: "project_submissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "portfolio_items_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "portfolios"
      referencedColumns: ["student_id"]
    }
                  ]
                },"portfolios": {
                  Row: {
                    "about": string | null,"consent_at": string | null,"consent_version": string | null,"created_at": string,"display_name": string,"headline": string | null,"published_at": string | null,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"show_certificates": boolean,"show_projects": boolean,"show_skills": boolean,"slug": string,"status": string,"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "about"?: string | null,"consent_at"?: string | null,"consent_version"?: string | null,"created_at"?: string,"display_name": string,"headline"?: string | null,"published_at"?: string | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"show_certificates"?: boolean,"show_projects"?: boolean,"show_skills"?: boolean,"slug": string,"status"?: string,"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "about"?: string | null,"consent_at"?: string | null,"consent_version"?: string | null,"created_at"?: string,"display_name"?: string,"headline"?: string | null,"published_at"?: string | null,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"show_certificates"?: boolean,"show_projects"?: boolean,"show_skills"?: boolean,"slug"?: string,"status"?: string,"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "portfolios_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "portfolios_student_id_fkey"
      columns: ["student_id"]
isOneToOne: true
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"email": string,"full_name": string,"id": string,"is_active": boolean,"must_change_password": boolean,"phone": string | null,"role": string,"updated_at": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"email": string,"full_name"?: string,"id": string,"is_active"?: boolean,"must_change_password"?: boolean,"phone"?: string | null,"role"?: string,"updated_at"?: string,"username"?: string | null
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"must_change_password"?: boolean,"phone"?: string | null,"role"?: string,"updated_at"?: string,"username"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"project_submission_history": {
                  Row: {
                    "actor_id": string | null,"event": string,"feedback": string | null,"file_path": string | null,"id": number,"marks": number | null,"notes": string | null,"presentation_status": string | null,"project_url": string | null,"recorded_at": string,"status": string,"student_id": string,"submission_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"event": string,"feedback"?: string | null,"file_path"?: string | null,"id"?: never,"marks"?: number | null,"notes"?: string | null,"presentation_status"?: string | null,"project_url"?: string | null,"recorded_at"?: string,"status": string,"student_id": string,"submission_id": string
                  }
                  Update: {
                    "actor_id"?: string | null,"event"?: string,"feedback"?: string | null,"file_path"?: string | null,"id"?: never,"marks"?: number | null,"notes"?: string | null,"presentation_status"?: string | null,"project_url"?: string | null,"recorded_at"?: string,"status"?: string,"student_id"?: string,"submission_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_submission_history_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "project_submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"project_submissions": {
                  Row: {
                    "created_at": string,"feedback": string | null,"file_path": string | null,"id": string,"marks": number | null,"notes": string | null,"presentation_at": string | null,"presentation_status": string,"project_id": string,"project_url": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"student_id": string,"submitted_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"feedback"?: string | null,"file_path"?: string | null,"id"?: string,"marks"?: number | null,"notes"?: string | null,"presentation_at"?: string | null,"presentation_status"?: string,"project_id": string,"project_url"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"student_id": string,"submitted_at"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"feedback"?: string | null,"file_path"?: string | null,"id"?: string,"marks"?: number | null,"notes"?: string | null,"presentation_at"?: string | null,"presentation_status"?: string,"project_id"?: string,"project_url"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"student_id"?: string,"submitted_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_submissions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_submissions_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_submissions_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"project_team_members": {
                  Row: {
                    "added_at": string,"project_id": string,"student_id": string,"team_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"project_id": string,"student_id": string,"team_id": string
                  }
                  Update: {
                    "added_at"?: string,"project_id"?: string,"student_id"?: string,"team_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_team_members_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_team_members_team_id_project_id_fkey"
      columns: ["team_id","project_id"]
isOneToOne: false
      referencedRelation: "project_teams"
      referencedColumns: ["id","project_id"]
    }
                  ]
                },"project_teams": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"project_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"project_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"project_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_teams_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "batch_id": string,"created_at": string,"created_by": string | null,"deadline": string,"description": string | null,"id": string,"instructions": string | null,"is_team": boolean,"kind": string,"max_marks": number,"mentor_id": string | null,"requires_presentation": boolean,"sequence": number,"start_date": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"created_at"?: string,"created_by"?: string | null,"deadline": string,"description"?: string | null,"id"?: string,"instructions"?: string | null,"is_team"?: boolean,"kind": string,"max_marks"?: number,"mentor_id"?: string | null,"requires_presentation"?: boolean,"sequence"?: number,"start_date"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "batch_id"?: string,"created_at"?: string,"created_by"?: string | null,"deadline"?: string,"description"?: string | null,"id"?: string,"instructions"?: string | null,"is_team"?: boolean,"kind"?: string,"max_marks"?: number,"mentor_id"?: string | null,"requires_presentation"?: boolean,"sequence"?: number,"start_date"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_mentor_id_fkey"
      columns: ["mentor_id"]
isOneToOne: false
      referencedRelation: "trainers"
      referencedColumns: ["id"]
    }
                  ]
                },"referral_codes": {
                  Row: {
                    "code": string,"created_at": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"student_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "referral_codes_student_id_fkey"
      columns: ["student_id"]
isOneToOne: true
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"referrals": {
                  Row: {
                    "admin_note": string | null,"city": string | null,"course_id": string | null,"created_at": string,"email": string | null,"full_name": string,"id": string,"ip_hash": string | null,"message": string | null,"phone": string,"referrer_student_id": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_note"?: string | null,"city"?: string | null,"course_id"?: string | null,"created_at"?: string,"email"?: string | null,"full_name": string,"id"?: string,"ip_hash"?: string | null,"message"?: string | null,"phone": string,"referrer_student_id": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "admin_note"?: string | null,"city"?: string | null,"course_id"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string,"id"?: string,"ip_hash"?: string | null,"message"?: string | null,"phone"?: string,"referrer_student_id"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "referrals_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "referrals_referrer_student_id_fkey"
      columns: ["referrer_student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"security_events": {
                  Row: {
                    "created_at": string,"details": NonNullable<Json>,"event_type": string,"id": number,"ip_hash": string | null,"login_hash": string | null,"profile_id": string | null,"severity": string,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details"?: NonNullable<Json>,"event_type": string,"id"?: never,"ip_hash"?: string | null,"login_hash"?: string | null,"profile_id"?: string | null,"severity"?: string,"user_agent"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"details"?: NonNullable<Json>,"event_type"?: string,"id"?: never,"ip_hash"?: string | null,"login_hash"?: string | null,"profile_id"?: string | null,"severity"?: string,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "security_events_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"session_changes": {
                  Row: {
                    "change": string,"changed_at": string,"changed_by": string | null,"details": NonNullable<Json>,"id": number,"new_ends_at": string | null,"new_starts_at": string | null,"old_ends_at": string | null,"old_starts_at": string | null,"reason": string | null,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "change": string,"changed_at"?: string,"changed_by"?: string | null,"details"?: NonNullable<Json>,"id"?: never,"new_ends_at"?: string | null,"new_starts_at"?: string | null,"old_ends_at"?: string | null,"old_starts_at"?: string | null,"reason"?: string | null,"session_id": string
                  }
                  Update: {
                    "change"?: string,"changed_at"?: string,"changed_by"?: string | null,"details"?: NonNullable<Json>,"id"?: never,"new_ends_at"?: string | null,"new_starts_at"?: string | null,"old_ends_at"?: string | null,"old_starts_at"?: string | null,"reason"?: string | null,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_changes_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "class_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_leave": {
                  Row: {
                    "created_at": string,"created_by": string | null,"end_date": string,"id": string,"kind": string,"reason": string,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"start_date": string,"status": string,"trainer_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"end_date": string,"id"?: string,"kind": string,"reason": string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"start_date": string,"status"?: string,"trainer_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"end_date"?: string,"id"?: string,"kind"?: string,"reason"?: string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"start_date"?: string,"status"?: string,"trainer_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_leave_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_leave_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_leave_trainer_id_fkey"
      columns: ["trainer_id"]
isOneToOne: false
      referencedRelation: "trainers"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_profiles": {
                  Row: {
                    "admin_notes": string | null,"bio": string | null,"created_at": string,"employment_type": string | null,"experience_years": number | null,"joining_date": string | null,"max_weekly_hours": number | null,"qualifications": string | null,"skills": (string)[],"trainer_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_notes"?: string | null,"bio"?: string | null,"created_at"?: string,"employment_type"?: string | null,"experience_years"?: number | null,"joining_date"?: string | null,"max_weekly_hours"?: number | null,"qualifications"?: string | null,"skills"?: (string)[],"trainer_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "admin_notes"?: string | null,"bio"?: string | null,"created_at"?: string,"employment_type"?: string | null,"experience_years"?: number | null,"joining_date"?: string | null,"max_weekly_hours"?: number | null,"qualifications"?: string | null,"skills"?: (string)[],"trainer_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_profiles_trainer_id_fkey"
      columns: ["trainer_id"]
isOneToOne: true
      referencedRelation: "trainers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_profiles_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"student_badges": {
                  Row: {
                    "awarded_at": string,"badge_key": string,"evidence": NonNullable<Json>,"id": string,"revoke_reason": string | null,"revoked_at": string | null,"revoked_by": string | null,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "awarded_at"?: string,"badge_key": string,"evidence"?: NonNullable<Json>,"id"?: string,"revoke_reason"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"student_id": string
                  }
                  Update: {
                    "awarded_at"?: string,"badge_key"?: string,"evidence"?: NonNullable<Json>,"id"?: string,"revoke_reason"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_badges_badge_key_fkey"
      columns: ["badge_key"]
isOneToOne: false
      referencedRelation: "badges"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "student_badges_revoked_by_fkey"
      columns: ["revoked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_badges_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"student_documents": {
                  Row: {
                    "created_at": string,"doc_type": string,"file_name": string,"file_path": string,"id": string,"mime_type": string,"size_bytes": number,"student_id": string,"uploaded_by": string | null,"verified": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"doc_type": string,"file_name": string,"file_path": string,"id"?: string,"mime_type": string,"size_bytes": number,"student_id": string,"uploaded_by"?: string | null,"verified"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"doc_type"?: string,"file_name"?: string,"file_path"?: string,"id"?: string,"mime_type"?: string,"size_bytes"?: number,"student_id"?: string,"uploaded_by"?: string | null,"verified"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_documents_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_documents_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"student_followups": {
                  Row: {
                    "created_at": string,"created_by": string | null,"done_at": string | null,"done_by": string | null,"follow_up_on": string | null,"id": string,"note": string,"status": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"done_by"?: string | null,"follow_up_on"?: string | null,"id"?: string,"note": string,"status"?: string,"student_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"done_by"?: string | null,"follow_up_on"?: string | null,"id"?: string,"note"?: string,"status"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_followups_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_followups_done_by_fkey"
      columns: ["done_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_followups_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"students": {
                  Row: {
                    "address": string | null,"admission_date": string,"archived_at": string | null,"created_at": string,"created_by": string | null,"date_of_birth": string | null,"email": string,"emergency_contact_name": string | null,"emergency_contact_phone": string | null,"full_name": string,"id": string,"invited_at": string | null,"phone": string,"photo_path": string | null,"portfolio_url": string | null,"profile_id": string | null,"resume_path": string | null,"resume_url": string | null,"skills": (string)[],"status": string,"student_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"admission_date"?: string,"archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"date_of_birth"?: string | null,"email": string,"emergency_contact_name"?: string | null,"emergency_contact_phone"?: string | null,"full_name": string,"id"?: string,"invited_at"?: string | null,"phone": string,"photo_path"?: string | null,"portfolio_url"?: string | null,"profile_id"?: string | null,"resume_path"?: string | null,"resume_url"?: string | null,"skills"?: (string)[],"status"?: string,"student_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"admission_date"?: string,"archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"date_of_birth"?: string | null,"email"?: string,"emergency_contact_name"?: string | null,"emergency_contact_phone"?: string | null,"full_name"?: string,"id"?: string,"invited_at"?: string | null,"phone"?: string,"photo_path"?: string | null,"portfolio_url"?: string | null,"profile_id"?: string | null,"resume_path"?: string | null,"resume_url"?: string | null,"skills"?: (string)[],"status"?: string,"student_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "students_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"submission_history": {
                  Row: {
                    "attempt": number,"content_text": string | null,"external_url": string | null,"feedback": string | null,"file_path": string | null,"id": number,"is_late": boolean | null,"marks": number | null,"recorded_at": string,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"submission_id": string,"submitted_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt": number,"content_text"?: string | null,"external_url"?: string | null,"feedback"?: string | null,"file_path"?: string | null,"id"?: never,"is_late"?: boolean | null,"marks"?: number | null,"recorded_at"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status": string,"submission_id": string,"submitted_at"?: string | null
                  }
                  Update: {
                    "attempt"?: number,"content_text"?: string | null,"external_url"?: string | null,"feedback"?: string | null,"file_path"?: string | null,"id"?: never,"is_late"?: boolean | null,"marks"?: number | null,"recorded_at"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"submission_id"?: string,"submitted_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "submission_history_submission_id_fkey"
      columns: ["submission_id"]
isOneToOne: false
      referencedRelation: "submissions"
      referencedColumns: ["id"]
    }
                  ]
                },"submissions": {
                  Row: {
                    "assignment_id": string,"attempt": number,"content_text": string | null,"created_at": string,"external_url": string | null,"feedback": string | null,"file_path": string | null,"first_submitted_at": string | null,"id": string,"is_late": boolean,"marks": number | null,"original_deadline": string,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"student_id": string,"submitted_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_id": string,"attempt"?: number,"content_text"?: string | null,"created_at"?: string,"external_url"?: string | null,"feedback"?: string | null,"file_path"?: string | null,"first_submitted_at"?: string | null,"id"?: string,"is_late"?: boolean,"marks"?: number | null,"original_deadline": string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"student_id": string,"submitted_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "assignment_id"?: string,"attempt"?: number,"content_text"?: string | null,"created_at"?: string,"external_url"?: string | null,"feedback"?: string | null,"file_path"?: string | null,"first_submitted_at"?: string | null,"id"?: string,"is_late"?: boolean,"marks"?: number | null,"original_deadline"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"student_id"?: string,"submitted_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "submissions_assignment_id_fkey"
      columns: ["assignment_id"]
isOneToOne: false
      referencedRelation: "assignments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "submissions_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"support_ticket_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"event": string,"from_value": string | null,"id": number,"ticket_id": string,"to_value": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"event": string,"from_value"?: string | null,"id"?: never,"ticket_id": string,"to_value"?: string | null
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"event"?: string,"from_value"?: string | null,"id"?: never,"ticket_id"?: string,"to_value"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_ticket_events_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "support_tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"support_ticket_messages": {
                  Row: {
                    "attachment_name": string | null,"attachment_path": string | null,"author_id": string,"author_name": string | null,"author_role": string | null,"body": string,"created_at": string,"id": string,"is_internal": boolean,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attachment_name"?: string | null,"attachment_path"?: string | null,"author_id": string,"author_name"?: string | null,"author_role"?: string | null,"body": string,"created_at"?: string,"id"?: string,"is_internal"?: boolean,"ticket_id": string
                  }
                  Update: {
                    "attachment_name"?: string | null,"attachment_path"?: string | null,"author_id"?: string,"author_name"?: string | null,"author_role"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"is_internal"?: boolean,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_ticket_messages_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_ticket_messages_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "support_tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"support_tickets": {
                  Row: {
                    "assigned_name": string | null,"assigned_to": string | null,"category": string,"closed_at": string | null,"created_at": string,"description": string,"id": string,"last_activity_at": string,"priority": string,"requester_id": string,"requester_name": string | null,"requester_role": string | null,"resolution_note": string | null,"resolved_at": string | null,"status": string,"student_id": string | null,"subject": string,"ticket_no": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_name"?: string | null,"assigned_to"?: string | null,"category": string,"closed_at"?: string | null,"created_at"?: string,"description": string,"id"?: string,"last_activity_at"?: string,"priority"?: string,"requester_id": string,"requester_name"?: string | null,"requester_role"?: string | null,"resolution_note"?: string | null,"resolved_at"?: string | null,"status"?: string,"student_id"?: string | null,"subject": string,"ticket_no"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "assigned_name"?: string | null,"assigned_to"?: string | null,"category"?: string,"closed_at"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"last_activity_at"?: string,"priority"?: string,"requester_id"?: string,"requester_name"?: string | null,"requester_role"?: string | null,"resolution_note"?: string | null,"resolved_at"?: string | null,"status"?: string,"student_id"?: string | null,"subject"?: string,"ticket_no"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_tickets_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"trainer_availability": {
                  Row: {
                    "created_at": string,"end_time": string,"id": string,"note": string | null,"start_time": string,"trainer_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"end_time": string,"id"?: string,"note"?: string | null,"start_time": string,"trainer_id": string,"weekday": number
                  }
                  Update: {
                    "created_at"?: string,"end_time"?: string,"id"?: string,"note"?: string | null,"start_time"?: string,"trainer_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "trainer_availability_trainer_id_fkey"
      columns: ["trainer_id"]
isOneToOne: false
      referencedRelation: "trainers"
      referencedColumns: ["id"]
    }
                  ]
                },"trainers": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string,"id": string,"phone": string | null,"profile_id": string | null,"specialization": string | null,"status": string,"trainer_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name": string,"id"?: string,"phone"?: string | null,"profile_id"?: string | null,"specialization"?: string | null,"status"?: string,"trainer_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"phone"?: string | null,"profile_id"?: string | null,"specialization"?: string | null,"status"?: string,"trainer_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "trainers_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workflow_deliveries": {
                  Row: {
                    "created_at": string,"rule_key": string,"target_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"rule_key": string,"target_key": string
                  }
                  Update: {
                    "created_at"?: string,"rule_key"?: string,"target_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workflow_deliveries_rule_key_fkey"
      columns: ["rule_key"]
isOneToOne: false
      referencedRelation: "workflow_rules"
      referencedColumns: ["key"]
    }
                  ]
                },"workflow_rules": {
                  Row: {
                    "channel": string,"consecutive_failures": number,"description": string,"enabled": boolean,"interval_minutes": number,"key": string,"last_run_at": string | null,"last_status": string | null,"max_retries": number,"name": string,"params": NonNullable<Json>,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "channel"?: string,"consecutive_failures"?: number,"description": string,"enabled"?: boolean,"interval_minutes"?: number,"key": string,"last_run_at"?: string | null,"last_status"?: string | null,"max_retries"?: number,"name": string,"params"?: NonNullable<Json>,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "channel"?: string,"consecutive_failures"?: number,"description"?: string,"enabled"?: boolean,"interval_minutes"?: number,"key"?: string,"last_run_at"?: string | null,"last_status"?: string | null,"max_retries"?: number,"name"?: string,"params"?: NonNullable<Json>,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "workflow_rules_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workflow_runs": {
                  Row: {
                    "attempt": number,"error": string | null,"finished_at": string | null,"id": number,"items": number,"rule_key": string,"started_at": string,"started_by": string | null,"status": string,"trigger": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt"?: number,"error"?: string | null,"finished_at"?: string | null,"id"?: never,"items"?: number,"rule_key": string,"started_at"?: string,"started_by"?: string | null,"status"?: string,"trigger"?: string
                  }
                  Update: {
                    "attempt"?: number,"error"?: string | null,"finished_at"?: string | null,"id"?: never,"items"?: number,"rule_key"?: string,"started_at"?: string,"started_by"?: string | null,"status"?: string,"trigger"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workflow_runs_rule_key_fkey"
      columns: ["rule_key"]
isOneToOne: false
      referencedRelation: "workflow_rules"
      referencedColumns: ["key"]
    }
                  ]
                }
          }
          Views: {
            "student_points_summary": {
                  Row: {
                    "balance": number | null,"corrections": number | null,"deducted": number | null,"earned": number | null,"student_id": string,"transactions": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "points_transactions_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "academy_network_match":
{ Args: { "p_ip": string }; Returns: Json
                           },
"add_library_version":
{ Args: { "p_item": string,"p_mime": string,"p_name": string,"p_note": string,"p_path": string,"p_size": number }; Returns: number
                           },
"admin_account_status":
{ Args: Record<PropertyKey, never>; Returns: {
              "email_confirmed_at": string,"invited_at": string,"last_sign_in_at": string,"profile_id": string
            }[]
                           },
"admin_end_user_sessions":
{ Args: { "p_profile": string }; Returns: number
                           },
"admin_student_report":
{ Args: { "p_day"?: string }; Returns: {
              "absent_30": number,"absent_streak": number,"batch_codes": string,"fee_overdue": number,"followup_id": string,"followup_note": string,"followup_on": string,"full_name": string,"guardian_name": string,"guardian_phone": string,"last_present": string,"leave_days_month": number,"leave_reason": string,"leave_until": string,"marked_30": number,"missed_assignments": number,"next_leave_from": string,"next_leave_to": string,"pending_leave_from": string,"pending_leave_id": string,"pending_leave_reason": string,"pending_leave_to": string,"phone": string,"points": number,"rate_30": number,"student_code": string,"student_id": string,"today_starts_at": string,"today_status": string
            }[]
                           },
"admin_user_sessions":
{ Args: { "p_profile": string }; Returns: {
              "aal": string,"created_at": string,"session_id": string,"updated_at": string,"user_agent": string
            }[]
                           },
"admit_student":
{ Args: { "p_address": string,"p_admission_date": string,"p_batch": string,"p_course": string,"p_date_of_birth"?: string,"p_email": string,"p_emergency_name": string,"p_emergency_phone": string,"p_fee_amount": number,"p_fee_due"?: string,"p_full_name": string,"p_phone": string,"p_status"?: string,"p_student_id"?: string }; Returns: Json
                           },
"approve_certificate":
{ Args: { "p_completion_date"?: string,"p_enrollment": string }; Returns: string
                           },
"assert_admin":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"asset_maintenance_close":
{ Args: { "p_condition": string,"p_cost": number,"p_id": string,"p_resolution": string }; Returns: undefined
                           },
"asset_maintenance_open":
{ Args: { "p_asset": string,"p_issue": string,"p_vendor": string }; Returns: string
                           },
"assign_asset":
{ Args: { "p_asset": string,"p_batch": string,"p_due": string,"p_location": string,"p_notes": string,"p_profile": string }; Returns: string
                           },
"assignment_final_deadline":
{ Args: { "a": Omit<Database["public"]['Tables']["assignments"]['Row'], Database["public"]['Tables']["assignments"]['ComputedFields']> }; Returns: string
                           },
"attendance_status_for":
{ Args: { "p_late_until": number,"p_minutes_after_start": number,"p_present_until": number }; Returns: string
                           },
"attendance_summary":
{ Args: { "p_batch": string,"p_student": string }; Returns: Json
                           },
"award_badges_internal":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"badge_progress":
{ Args: { "p_criteria": string,"p_student": string }; Returns: number
                           },
"batch_leaderboard":
{ Args: { "p_batch": string,"p_days"?: number }; Returns: {
              "display_name": string,"is_me": boolean,"points": number,"rank": number
            }[]
                           },
"can_edit_library_item":
{ Args: { "i": Omit<Database["public"]['Tables']["library_items"]['Row'], Database["public"]['Tables']["library_items"]['ComputedFields']> }; Returns: boolean
                           },
"can_manage_batch":
{ Args: { "p_batch": string }; Returns: boolean
                           },
"can_manage_course":
{ Args: { "p_course": string }; Returns: boolean
                           },
"can_mentor_internship":
{ Args: { "p_internship": string }; Returns: boolean
                           },
"can_see_library_item":
{ Args: { "i": Omit<Database["public"]['Tables']["library_items"]['Row'], Database["public"]['Tables']["library_items"]['ComputedFields']> }; Returns: boolean
                           },
"can_see_ticket":
{ Args: { "p_ticket": string }; Returns: boolean
                           },
"can_view_internship":
{ Args: { "p_internship": string }; Returns: boolean
                           },
"cancel_sessions_for_holiday":
{ Args: { "p_holiday": string }; Returns: number
                           },
"certificate_eligibility":
{ Args: { "p_enrollment": string }; Returns: Json
                           },
"certificate_overview":
{ Args: { "p_batch"?: string }; Returns: {
              "eligibility": Json,"enrollment_id": string
            }[]
                           },
"check_in_core":
{ Args: { "p_accuracy": number,"p_ip": unknown,"p_lat": number,"p_lng": number,"p_session": string,"p_student": string,"p_user": string }; Returns: Json
                           },
"claim_device":
{ Args: { "p_device": string,"p_label"?: string,"p_request"?: boolean }; Returns: string
                           },
"close_expired_exam_attempts_internal":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"decide_device_request":
{ Args: { "p_approve": boolean,"p_request": string }; Returns: undefined
                           },
"enroll_student":
{ Args: { "p_batch": string,"p_fee_amount": number,"p_fee_due"?: string,"p_student": string }; Returns: string
                           },
"event_seat_counts":
{ Args: { "p_events": (string)[] }; Returns: {
              "event_id": string,"registered": number
            }[]
                           },
"exam_attempt_paper":
{ Args: { "p_attempt": string }; Returns: Json
                           },
"exam_recompute":
{ Args: { "p_attempt": string }; Returns: undefined
                           },
"fee_paid_total":
{ Args: { "p_fee": string }; Returns: number
                           },
"fee_status":
{ Args: { "p_due": string,"p_paid": number,"p_total": number,"p_waived": number }; Returns: string
                           },
"finish_exam_attempt_internal":
{ Args: { "p_attempt": string,"p_auto": boolean }; Returns: undefined
                           },
"followup_reminders_internal":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"generate_batch_sessions":
{ Args: { "p_batch": string,"p_from"?: string,"p_to"?: string }; Returns: number
                           },
"grade_exam_answer":
{ Args: { "p_attempt": string,"p_feedback"?: string,"p_marks": number,"p_question": string }; Returns: undefined
                           },
"has_contact_details":
{ Args: { "p": string }; Returns: boolean
                           },
"haversine_m":
{ Args: { "lat1": number,"lat2": number,"lon1": number,"lon2": number }; Returns: number
                           },
"ip_on_academy_network":
{ Args: { "p_ip": unknown }; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_holiday":
{ Args: { "p_batch": string,"p_day": string }; Returns: boolean
                           },
"is_service_call":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"job_health":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": boolean,"failures_7d": number,"jobname": string,"last_message": string,"last_start": string,"last_status": string,"runs_7d": number,"schedule": string
            }[]
                           },
"lesson_course_id":
{ Args: { "p_module": string }; Returns: string
                           },
"log_action":
{ Args: { "p_action": string,"p_details"?: Json,"p_entity": string,"p_entity_id": string }; Returns: undefined
                           },
"log_app_error":
{ Args: { "p_code"?: string,"p_message": string,"p_path"?: string,"p_profile"?: string,"p_source": string }; Returns: undefined
                           },
"log_security_event":
{ Args: { "p_details"?: Json,"p_event": string,"p_ip_hash"?: string,"p_login_hash"?: string,"p_profile"?: string,"p_user_agent"?: string }; Returns: undefined
                           },
"low_points_alerts_internal":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"low_points_students":
{ Args: { "p_limit"?: number }; Returns: {
              "balance": number,"full_name": string,"student_code": string,"student_id": string
            }[]
                           },
"make_username":
{ Args: { "p_email": string,"p_name": string }; Returns: string
                           },
"mark_announcements_read":
{ Args: { "p_ids": (string)[] }; Returns: number
                           },
"mark_notifications_read":
{ Args: { "p_ids"?: (string)[] }; Returns: undefined
                           },
"my_assets":
{ Args: Record<PropertyKey, never>; Returns: {
              "asset_tag": string,"assigned_at": string,"brand_model": string,"category": string,"condition_in": string,"condition_out": string,"due_back": string,"name": string,"returned_at": string,"serial_number": string
            }[]
                           },
"my_badge_progress":
{ Args: Record<PropertyKey, never>; Returns: {
              "awarded_at": string,"badge_key": string,"description": string,"name": string,"progress": number,"revoked": boolean,"threshold": number
            }[]
                           },
"my_batch_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_course_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_enrolled_batch_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_enrolled_course_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_exam_attempts":
{ Args: { "p_exam"?: string }; Returns: {
              "attempt_id": string,"attempt_no": number,"auto_submitted": boolean,"deadline_at": string,"exam_id": string,"feedback": string,"max_score": number,"passed": boolean,"results_visible": boolean,"started_at": string,"status": string,"submitted_at": string,"total_score": number
            }[]
                           },
"my_exam_result":
{ Args: { "p_attempt": string }; Returns: Json
                           },
"my_placements":
{ Args: Record<PropertyKey, never>; Returns: {
              "applied_on": string,"company": string,"id": string,"job_role": string,"offer_details": string,"offer_status": string,"outcome": string,"status": string,"updated_at": string
            }[]
                           },
"my_project_team":
{ Args: { "p_project": string }; Returns: {
              "full_name": string,"is_me": boolean,"student_code": string,"team_name": string
            }[]
                           },
"my_referral_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_referrals":
{ Args: Record<PropertyKey, never>; Returns: {
              "course_name": string,"created_at": string,"full_name": string,"id": string,"status": string
            }[]
                           },
"my_role":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_student_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_taught_course_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_taught_student_ids":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"my_trainer_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"next_code":
{ Args: { "p_prefix": string,"p_scope": string,"p_year"?: number }; Returns: string
                           },
"normalize_person_name":
{ Args: { "p": string }; Returns: string
                           },
"notify":
{ Args: { "p_body"?: string,"p_link"?: string,"p_recipient": string,"p_title": string,"p_type": string }; Returns: undefined
                           },
"notify_admins":
{ Args: { "p_body": string,"p_except"?: string,"p_link": string,"p_title": string }; Returns: undefined
                           },
"notify_batch_students":
{ Args: { "p_batch": string,"p_body": string,"p_link": string,"p_title": string,"p_type": string }; Returns: undefined
                           },
"placement_student":
{ Args: { "p_placement": string }; Returns: string
                           },
"points_adjust":
{ Args: { "p_key": string,"p_points": number,"p_reason": string,"p_student": string }; Returns: string
                           },
"points_admin_reverse":
{ Args: { "p_reason": string,"p_tx": string }; Returns: undefined
                           },
"points_award":
{ Args: { "p_reason": string,"p_rule": string,"p_source_id": string,"p_source_type": string,"p_student": string }; Returns: undefined
                           },
"points_award_behaviour":
{ Args: { "p_key": string,"p_points": number,"p_reason": string,"p_student": string }; Returns: string
                           },
"points_balance":
{ Args: { "p_student": string }; Returns: number
                           },
"points_finalize_session":
{ Args: { "p_session": string }; Returns: undefined
                           },
"points_history":
{ Args: { "p_limit"?: number,"p_student": string }; Returns: {
              "actor_name": string,"created_at": string,"id": string,"kind": string,"points": number,"reason": string,"requested_points": number,"reversed_at": string,"reverses_id": string,"rule_key": string,"rule_version": number,"source_type": string
            }[]
                           },
"points_insert":
{ Args: { "p_kind": string,"p_points": number,"p_reason": string,"p_reverses"?: string,"p_rule": string,"p_source_id": string,"p_source_type": string,"p_student": string,"p_version": number }; Returns: string
                           },
"points_reminders_internal":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"points_request_deduction":
{ Args: { "p_points": number,"p_reason": string,"p_student": string }; Returns: string
                           },
"points_reverse_like":
{ Args: { "p_pattern": string,"p_reason": string,"p_source_type": string }; Returns: undefined
                           },
"points_reverse_source":
{ Args: { "p_keep"?: (string)[],"p_reason": string,"p_source_id": string,"p_source_type": string }; Returns: undefined
                           },
"points_reverse_tx":
{ Args: { "p_reason": string,"p_tx": string }; Returns: undefined
                           },
"points_review_request":
{ Args: { "p_approve": boolean,"p_note": string,"p_request": string }; Returns: undefined
                           },
"points_send_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"points_start":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"points_sync_attendance":
{ Args: { "p_session": string,"p_student": string }; Returns: undefined
                           },
"points_sync_late_streak":
{ Args: { "p_batch": string,"p_student": string }; Returns: undefined
                           },
"points_sync_missed":
{ Args: { "p_assignment": string }; Returns: number
                           },
"points_sync_result":
{ Args: { "p_result": string }; Returns: undefined
                           },
"points_sync_submission":
{ Args: { "p_submission": string }; Returns: undefined
                           },
"profile_id_for_email":
{ Args: { "p_email": string }; Returns: string
                           },
"public_portfolio":
{ Args: { "p_slug": string }; Returns: Json
                           },
"publish_scheduled_announcements_internal":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"record_assessment_result":
{ Args: { "p_assessment": string,"p_feedback": string,"p_score": number,"p_student": string }; Returns: undefined
                           },
"record_library_download":
{ Args: { "p_item": string }; Returns: Json
                           },
"register_for_event":
{ Args: { "p_cancel"?: boolean,"p_event": string }; Returns: string
                           },
"reject_certificate":
{ Args: { "p_enrollment": string,"p_reason": string }; Returns: undefined
                           },
"release_exam_results":
{ Args: { "p_exam": string }; Returns: number
                           },
"remove_admin":
{ Args: { "p_profile": string }; Returns: undefined
                           },
"reset_account_device":
{ Args: { "p_profile": string }; Returns: undefined
                           },
"restore_admin":
{ Args: { "p_profile": string }; Returns: undefined
                           },
"results_visible":
{ Args: { "a": Omit<Database["public"]['Tables']["exam_attempts"]['Row'], Database["public"]['Tables']["exam_attempts"]['ComputedFields']>,"e": Omit<Database["public"]['Tables']["exams"]['Row'], Database["public"]['Tables']["exams"]['ComputedFields']> }; Returns: boolean
                           },
"return_asset":
{ Args: { "p_asset": string,"p_condition": string,"p_notes": string }; Returns: undefined
                           },
"review_attendance_correction":
{ Args: { "p_approve": boolean,"p_note"?: string,"p_request": string }; Returns: undefined
                           },
"review_portfolio":
{ Args: { "p_decision": string,"p_note"?: string,"p_student": string }; Returns: string
                           },
"review_project":
{ Args: { "p_decision": string,"p_feedback": string,"p_marks": number,"p_presentation_at"?: string,"p_presentation_status"?: string,"p_submission": string }; Returns: undefined
                           },
"review_submission":
{ Args: { "p_decision": string,"p_feedback": string,"p_marks": number,"p_submission": string }; Returns: undefined
                           },
"revoke_badge":
{ Args: { "p_award": string,"p_reason": string,"p_restore"?: boolean }; Returns: undefined
                           },
"revoke_certificate":
{ Args: { "p_certificate": string,"p_reason": string }; Returns: undefined
                           },
"room_key":
{ Args: { "p": string }; Returns: string
                           },
"run_badge_awards":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_daily_alerts":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"run_due_workflows":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"run_points_jobs":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"run_workflow_now":
{ Args: { "p_key": string }; Returns: {
              "attempt": number,
"error": string | null,
"finished_at": string | null,
"id": number,
"items": number,
"rule_key": string,
"started_at": string,
"started_by": string | null,
"status": string,
"trigger": string
            }
                          SetofOptions: {
        from: "*"
        to: "workflow_runs"
        isOneToOne: true
        isSetofReturn: false
      } },
"save_exam_answer":
{ Args: { "p_attempt": string,"p_question": string,"p_selected"?: (number)[],"p_text"?: string }; Returns: string
                           },
"scrub_text":
{ Args: { "p": string }; Returns: string
                           },
"send_announcement_notifications":
{ Args: { "a": Omit<Database["public"]['Tables']["announcements"]['Row'], Database["public"]['Tables']["announcements"]['ComputedFields']> }; Returns: undefined
                           },
"session_conflicts":
{ Args: { "p_batch": string,"p_end": string,"p_location": string,"p_session": string,"p_start": string,"p_trainer": string }; Returns: Json
                           },
"session_reminders_internal":
{ Args: { "p_minutes"?: number }; Returns: number
                           },
"sessions_during_leave":
{ Args: { "p_leave": string }; Returns: {
              "batch_code": string,"session_id": string,"starts_at": string,"status": string,"title": string
            }[]
                           },
"set_exam_feedback":
{ Args: { "p_attempt": string,"p_feedback": string }; Returns: undefined
                           },
"set_portfolio_visibility":
{ Args: { "p_action": string,"p_consent"?: boolean }; Returns: string
                           },
"staff_can_see_ticket":
{ Args: { "p_ticket": string }; Returns: boolean
                           },
"staff_mark_attendance":
{ Args: { "p_entries": Json,"p_reason"?: string,"p_session": string }; Returns: number
                           },
"staff_workload":
{ Args: { "p_week_start"?: string }; Returns: {
              "batches": number,"classes_week": number,"full_name": string,"hours_week": number,"leave_days_upcoming": number,"max_weekly_hours": number,"reviews_waiting": number,"status": string,"tickets_open": number,"trainer_code": string,"trainer_id": string
            }[]
                           },
"start_exam_attempt":
{ Args: { "p_exam": string }; Returns: string
                           },
"student_check_in":
{ Args: { "p_accuracy": number,"p_lat": number,"p_lng": number,"p_session": string }; Returns: Json
                           },
"student_check_in_verified":
{ Args: { "p_accuracy": number | null,"p_ip": string,"p_lat": number | null,"p_lng": number | null,"p_session": string,"p_user": string }; Returns: Json
                           },
"student_in_batch":
{ Args: { "p_batch": string,"p_student": string }; Returns: boolean
                           },
"submit_assignment":
{ Args: { "p_assignment": string,"p_file_path": string,"p_text": string,"p_url": string }; Returns: Json
                           },
"submit_exam_attempt":
{ Args: { "p_attempt": string }; Returns: string
                           },
"submit_project":
{ Args: { "p_file_path": string,"p_notes": string,"p_project": string,"p_url": string }; Returns: string
                           },
"trainer_available":
{ Args: { "p_end": string,"p_start": string,"p_trainer": string }; Returns: boolean
                           },
"trainer_placement_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "company": string,"job_role": string,"placement_id": string,"status": string,"student_id": string,"student_name": string,"updated_at": string
            }[]
                           },
"trainer_teaches_batch":
{ Args: { "p_batch": string }; Returns: boolean
                           },
"trainer_teaches_student":
{ Args: { "p_student": string }; Returns: boolean
                           },
"transfer_student":
{ Args: { "p_enrollment": string,"p_new_batch": string,"p_reason": string }; Returns: string
                           },
"trim_monitoring_logs_internal":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"try_uuid":
{ Args: { "p": string }; Returns: string
                           },
"update_support_ticket":
{ Args: { "p_assigned_to"?: string,"p_priority"?: string,"p_resolution_note"?: string,"p_status"?: string,"p_ticket": string,"p_unassign"?: boolean }; Returns: {
              "assigned_name": string | null,
"assigned_to": string | null,
"category": string,
"closed_at": string | null,
"created_at": string,
"description": string,
"id": string,
"last_activity_at": string,
"priority": string,
"requester_id": string,
"requester_name": string | null,
"requester_role": string | null,
"resolution_note": string | null,
"resolved_at": string | null,
"status": string,
"student_id": string | null,
"subject": string,
"ticket_no": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "support_tickets"
        isOneToOne: true
        isSetofReturn: false
      } },
"verify_certificate":
{ Args: { "p_token": string }; Returns: {
              "certificate_number": string,"completion_date": string,"course_name": string,"grade": string,"status": string,"student_name": string
            }[]
                           },
"verify_certificate_by_number":
{ Args: { "p_name": string,"p_number": string }; Returns: {
              "certificate_number": string,"completion_date": string,"course_name": string,"grade": string,"status": string,"student_name": string
            }[]
                           },
"workflow_execute":
{ Args: { "p_key": string }; Returns: number
                           },
"workflow_once":
{ Args: { "p_rule": string,"p_target": string }; Returns: boolean
                           },
"workflow_run":
{ Args: { "p_key": string,"p_trigger"?: string }; Returns: {
              "attempt": number,
"error": string | null,
"finished_at": string | null,
"id": number,
"items": number,
"rule_key": string,
"started_at": string,
"started_by": string | null,
"status": string,
"trigger": string
            }
                          SetofOptions: {
        from: "*"
        to: "workflow_runs"
        isOneToOne: true
        isSetofReturn: false
      } }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
