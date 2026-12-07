export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      integracao_credenciais: {
        Row: {
          access_token: string
          atualizado_em: string
          integracao_id: string
          loja_externa_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          atualizado_em?: string
          integracao_id: string
          loja_externa_id: string
        }
        Update: {
          access_token?: string
          atualizado_em?: string
          integracao_id?: string
          loja_externa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "integracao_credenciais_integracao_id_fkey"
            columns: ["integracao_id"]
            isOneToOne: true
            referencedRelation: "integracoes"
            referencedColumns: ["id"]
          },
        ]
      }
      integracoes: {
        Row: {
          ativo: boolean
          config: NonNullable<Json>
          created_at: string
          id: string
          loja_id: string
          plataforma: string
          ultimo_evento_em: string | null
          webhook_secret: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          loja_id: string
          plataforma: string
          ultimo_evento_em?: string | null
          webhook_secret?: string
        }
        Update: {
          ativo?: boolean
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          loja_id?: string
          plataforma?: string
          ultimo_evento_em?: string | null
          webhook_secret?: string
        }
        Relationships: [
          {
            foreignKeyName: "integracoes_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      loja_membros: {
        Row: {
          loja_id: string
          papel: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          loja_id: string
          papel?: string
          user_id: string
        }
        Update: {
          loja_id?: string
          papel?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "loja_membros_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      lojas: {
        Row: {
          alerta_ativo: boolean
          alerta_regra: string
          cnpj: string | null
          created_at: string
          id: string
          nome: string
          resumo_diario: boolean
          whatsapp_dono: string | null
          whatsapp_dono_usuario: string | null
        }
        ComputedFields: never
        Insert: {
          alerta_ativo?: boolean
          alerta_regra?: string
          cnpj?: string | null
          created_at?: string
          id?: string
          nome: string
          resumo_diario?: boolean
          whatsapp_dono?: string | null
          whatsapp_dono_usuario?: string | null
        }
        Update: {
          alerta_ativo?: boolean
          alerta_regra?: string
          cnpj?: string | null
          created_at?: string
          id?: string
          nome?: string
          resumo_diario?: boolean
          whatsapp_dono?: string | null
          whatsapp_dono_usuario?: string | null
        }
        Relationships: []
      }
      movimentacoes: {
        Row: {
          created_at: string
          id: string
          loja_id: string
          origem: string
          produto_id: string
          quantidade: number
          referencia_id: string | null
          tipo: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          loja_id: string
          origem: string
          produto_id: string
          quantidade: number
          referencia_id?: string | null
          tipo: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          loja_id?: string
          origem?: string
          produto_id?: string
          quantidade?: number
          referencia_id?: string | null
          tipo?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "movimentacoes_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "movimentacoes_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
        ]
      }
      nf_itens: {
        Row: {
          codigo_fornecedor: string | null
          custo_unitario: number
          descricao: string | null
          ean: string | null
          id: string
          nota_id: string
          produto_id: string | null
          quantidade: number
        }
        ComputedFields: never
        Insert: {
          codigo_fornecedor?: string | null
          custo_unitario: number
          descricao?: string | null
          ean?: string | null
          id?: string
          nota_id: string
          produto_id?: string | null
          quantidade: number
        }
        Update: {
          codigo_fornecedor?: string | null
          custo_unitario?: number
          descricao?: string | null
          ean?: string | null
          id?: string
          nota_id?: string
          produto_id?: string | null
          quantidade?: number
        }
        Relationships: [
          {
            foreignKeyName: "nf_itens_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "notas_fiscais"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nf_itens_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
        ]
      }
      notas_fiscais: {
        Row: {
          chave_acesso: string | null
          created_at: string
          emitida_em: string | null
          fornecedor_cnpj: string | null
          fornecedor_nome: string | null
          id: string
          loja_id: string
          numero: string | null
          serie: string | null
          status: string
          valor_total: number | null
          xml_path: string | null
        }
        ComputedFields: never
        Insert: {
          chave_acesso?: string | null
          created_at?: string
          emitida_em?: string | null
          fornecedor_cnpj?: string | null
          fornecedor_nome?: string | null
          id?: string
          loja_id: string
          numero?: string | null
          serie?: string | null
          status?: string
          valor_total?: number | null
          xml_path?: string | null
        }
        Update: {
          chave_acesso?: string | null
          created_at?: string
          emitida_em?: string | null
          fornecedor_cnpj?: string | null
          fornecedor_nome?: string | null
          id?: string
          loja_id?: string
          numero?: string | null
          serie?: string | null
          status?: string
          valor_total?: number | null
          xml_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notas_fiscais_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      produto_codigos_fornecedor: {
        Row: {
          cnpj_fornecedor: string
          codigo: string
          fator: number
          loja_id: string
          produto_id: string
        }
        ComputedFields: never
        Insert: {
          cnpj_fornecedor: string
          codigo: string
          fator?: number
          loja_id: string
          produto_id: string
        }
        Update: {
          cnpj_fornecedor?: string
          codigo?: string
          fator?: number
          loja_id?: string
          produto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "produto_codigos_fornecedor_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produto_codigos_fornecedor_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
        ]
      }
      produtos: {
        Row: {
          alertado: boolean
          ativo: boolean
          created_at: string
          custo: number
          ean: string | null
          id: string
          loja_id: string
          minimo: number
          nome: string
          preco: number
          quantidade: number
          sku: string
          unidade: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alertado?: boolean
          ativo?: boolean
          created_at?: string
          custo?: number
          ean?: string | null
          id?: string
          loja_id: string
          minimo?: number
          nome: string
          preco?: number
          quantidade?: number
          sku: string
          unidade?: string
          updated_at?: string
        }
        Update: {
          alertado?: boolean
          ativo?: boolean
          created_at?: string
          custo?: number
          ean?: string | null
          id?: string
          loja_id?: string
          minimo?: number
          nome?: string
          preco?: number
          quantidade?: number
          sku?: string
          unidade?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "produtos_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      venda_itens: {
        Row: {
          id: string
          preco_unitario: number
          produto_id: string
          quantidade: number
          venda_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          preco_unitario: number
          produto_id: string
          quantidade: number
          venda_id: string
        }
        Update: {
          id?: string
          preco_unitario?: number
          produto_id?: string
          quantidade?: number
          venda_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venda_itens_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venda_itens_venda_id_fkey"
            columns: ["venda_id"]
            isOneToOne: false
            referencedRelation: "vendas"
            referencedColumns: ["id"]
          },
        ]
      }
      vendas: {
        Row: {
          created_at: string
          id: string
          loja_id: string
          origem: string
          pedido_externo: string | null
          status: string
          total: number
          vendida_em: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          loja_id: string
          origem: string
          pedido_externo?: string | null
          status?: string
          total?: number
          vendida_em?: string
        }
        Update: {
          created_at?: string
          id?: string
          loja_id?: string
          origem?: string
          pedido_externo?: string | null
          status?: string
          total?: number
          vendida_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendas_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_logs: {
        Row: {
          created_at: string
          detalhes: Json | null
          id: string
          integracao_id: string | null
          loja_id: string
          mensagem: string | null
          pedido_externo: string | null
          plataforma: string
          resultado: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detalhes?: Json | null
          id?: string
          integracao_id?: string | null
          loja_id: string
          mensagem?: string | null
          pedido_externo?: string | null
          plataforma: string
          resultado: string
        }
        Update: {
          created_at?: string
          detalhes?: Json | null
          id?: string
          integracao_id?: string | null
          loja_id?: string
          mensagem?: string | null
          pedido_externo?: string | null
          plataforma?: string
          resultado?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_logs_integracao_id_fkey"
            columns: ["integracao_id"]
            isOneToOne: false
            referencedRelation: "integracoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "webhook_logs_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_acoes_pendentes: {
        Row: {
          criada_em: string
          dados: NonNullable<Json>
          loja_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          criada_em?: string
          dados: NonNullable<Json>
          loja_id: string
          tipo: string
        }
        Update: {
          criada_em?: string
          dados?: NonNullable<Json>
          loja_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_acoes_pendentes_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: true
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_mensagens: {
        Row: {
          created_at: string
          direcao: string
          enviada_em: string | null
          erro: string | null
          id: string
          loja_id: string
          parametros: Json | null
          produto_id: string | null
          status: string
          template: string | null
          tentativas: number
          texto: string
          tipo: string
          wa_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          direcao: string
          enviada_em?: string | null
          erro?: string | null
          id?: string
          loja_id: string
          parametros?: Json | null
          produto_id?: string | null
          status?: string
          template?: string | null
          tentativas?: number
          texto: string
          tipo?: string
          wa_id?: string | null
        }
        Update: {
          created_at?: string
          direcao?: string
          enviada_em?: string | null
          erro?: string | null
          id?: string
          loja_id?: string
          parametros?: Json | null
          produto_id?: string | null
          status?: string
          template?: string | null
          tentativas?: number
          texto?: string
          tipo?: string
          wa_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_mensagens_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_mensagens_produto_id_fkey"
            columns: ["produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      ajustar_contagem: {
        Args: { p_produto: string; p_quantidade: number }
        Returns: number
      }
      buscar_produtos: {
        Args: { p_busca: string; p_loja: string }
        Returns: {
          ean: string
          id: string
          minimo: number
          nome: string
          preco: number
          quantidade: number
          situacao: string
          sku: string
          unidade: string
        }[]
      }
      cancelar_venda: { Args: { p_venda: string }; Returns: boolean }
      criar_loja: {
        Args: { p_nome: string; p_whatsapp?: string }
        Returns: string
      }
      criar_produto: {
        Args: {
          p_custo?: number
          p_ean?: string
          p_loja: string
          p_minimo?: number
          p_nome: string
          p_preco?: number
          p_quantidade?: number
          p_sku: string
          p_unidade?: string
        }
        Returns: string
      }
      fmt_qtd: { Args: { x: number }; Returns: string }
      is_membro: { Args: { p_loja: string }; Returns: boolean }
      lancar_nfe: {
        Args: {
          p_itens: Json
          p_loja: string
          p_nota: Json
          p_xml_path?: string
        }
        Returns: string
      }
      movimentar_estoque: {
        Args: {
          p_origem: string
          p_produto: string
          p_qtd: number
          p_ref?: string
          p_tipo: string
        }
        Returns: undefined
      }
      pegar_mensagens_pendentes: {
        Args: { p_limite?: number }
        Returns: {
          created_at: string
          direcao: string
          enviada_em: string | null
          erro: string | null
          id: string
          loja_id: string
          parametros: Json | null
          produto_id: string | null
          status: string
          template: string | null
          tentativas: number
          texto: string
          tipo: string
          wa_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "whatsapp_mensagens"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      produtos_criticos: {
        Args: { p_loja: string }
        Returns: {
          id: string
          minimo: number
          nome: string
          quantidade: number
          situacao: string
          sku: string
          sugestao: number
          unidade: string
        }[]
      }
      registrar_venda: {
        Args: {
          p_data?: string
          p_itens: Json
          p_loja: string
          p_origem: string
          p_pedido_externo?: string
        }
        Returns: string
      }
      resumo_vendas: {
        Args: { p_fim: string; p_inicio: string; p_loja: string }
        Returns: Json
      }
      sem_acento: { Args: { t: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
