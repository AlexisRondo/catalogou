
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
            "admins": {
                  Row: {
                    "user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "user_id": string
                  }
                  Update: {
                    "user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"categorias": {
                  Row: {
                    "capa_foto_id": string | null,"id": string,"loja_id": string,"nome": string,"ordem": number
                  }
                  ComputedFields: never
                  Insert: {
                    "capa_foto_id"?: string | null,"id"?: string,"loja_id": string,"nome": string,"ordem"?: number
                  }
                  Update: {
                    "capa_foto_id"?: string | null,"id"?: string,"loja_id"?: string,"nome"?: string,"ordem"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "categorias_capa_foto_id_fkey"
      columns: ["capa_foto_id"]
isOneToOne: false
      referencedRelation: "fotos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categorias_capa_foto_id_fkey"
      columns: ["capa_foto_id"]
isOneToOne: false
      referencedRelation: "vitrine_fotos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categorias_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categorias_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"cores": {
                  Row: {
                    "hex": string,"id": string,"loja_id": string,"nome": string,"ordem": number,"produto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hex": string,"id"?: string,"loja_id": string,"nome": string,"ordem"?: number,"produto_id": string
                  }
                  Update: {
                    "hex"?: string,"id"?: string,"loja_id"?: string,"nome"?: string,"ordem"?: number,"produto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cores_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cores_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cores_produto_id_loja_id_fkey"
      columns: ["produto_id","loja_id"]
isOneToOne: false
      referencedRelation: "produtos"
      referencedColumns: ["id","loja_id"]
    },{
      foreignKeyName: "cores_produto_id_loja_id_fkey"
      columns: ["produto_id","loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_produtos"
      referencedColumns: ["id","loja_id"]
    }
                  ]
                },"fotos": {
                  Row: {
                    "caminho": string,"cor_id": string,"id": string,"loja_id": string,"ordem": number
                  }
                  ComputedFields: never
                  Insert: {
                    "caminho": string,"cor_id": string,"id"?: string,"loja_id": string,"ordem": number
                  }
                  Update: {
                    "caminho"?: string,"cor_id"?: string,"id"?: string,"loja_id"?: string,"ordem"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "fotos_cor_id_loja_id_fkey"
      columns: ["cor_id","loja_id"]
isOneToOne: false
      referencedRelation: "cores"
      referencedColumns: ["id","loja_id"]
    },{
      foreignKeyName: "fotos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fotos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"ia_uso_diario": {
                  Row: {
                    "dia": string,"loja_id": string,"mensagens": number,"tokens_cache_escrita": number,"tokens_cache_leitura": number,"tokens_entrada": number,"tokens_saida": number
                  }
                  ComputedFields: never
                  Insert: {
                    "dia": string,"loja_id": string,"mensagens"?: number,"tokens_cache_escrita"?: number,"tokens_cache_leitura"?: number,"tokens_entrada"?: number,"tokens_saida"?: number
                  }
                  Update: {
                    "dia"?: string,"loja_id"?: string,"mensagens"?: number,"tokens_cache_escrita"?: number,"tokens_cache_leitura"?: number,"tokens_entrada"?: number,"tokens_saida"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "ia_uso_diario_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ia_uso_diario_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"lojas": {
                  Row: {
                    "assistente_ligada": boolean,"capa_destaques_foto_id": string | null,"capa_novidades_foto_id": string | null,"colecao_titulo": string | null,"cor_destaque": string,"criado_em": string,"dono_id": string,"id": string,"informacoes": string,"limite_ia_dia": number,"logo_caminho": string | null,"motivo_recusa": string | null,"nome": string,"pedido_minimo_tipo": string | null,"pedido_minimo_valor": number | null,"slug": string,"status": string,"whatsapp": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assistente_ligada"?: boolean,"capa_destaques_foto_id"?: string | null,"capa_novidades_foto_id"?: string | null,"colecao_titulo"?: string | null,"cor_destaque"?: string,"criado_em"?: string,"dono_id"?: string,"id"?: string,"informacoes"?: string,"limite_ia_dia"?: number,"logo_caminho"?: string | null,"motivo_recusa"?: string | null,"nome": string,"pedido_minimo_tipo"?: string | null,"pedido_minimo_valor"?: number | null,"slug": string,"status"?: string,"whatsapp": string
                  }
                  Update: {
                    "assistente_ligada"?: boolean,"capa_destaques_foto_id"?: string | null,"capa_novidades_foto_id"?: string | null,"colecao_titulo"?: string | null,"cor_destaque"?: string,"criado_em"?: string,"dono_id"?: string,"id"?: string,"informacoes"?: string,"limite_ia_dia"?: number,"logo_caminho"?: string | null,"motivo_recusa"?: string | null,"nome"?: string,"pedido_minimo_tipo"?: string | null,"pedido_minimo_valor"?: number | null,"slug"?: string,"status"?: string,"whatsapp"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lojas_capa_destaques_foto_id_fkey"
      columns: ["capa_destaques_foto_id"]
isOneToOne: false
      referencedRelation: "fotos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lojas_capa_destaques_foto_id_fkey"
      columns: ["capa_destaques_foto_id"]
isOneToOne: false
      referencedRelation: "vitrine_fotos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lojas_capa_novidades_foto_id_fkey"
      columns: ["capa_novidades_foto_id"]
isOneToOne: false
      referencedRelation: "fotos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lojas_capa_novidades_foto_id_fkey"
      columns: ["capa_novidades_foto_id"]
isOneToOne: false
      referencedRelation: "vitrine_fotos"
      referencedColumns: ["id"]
    }
                  ]
                },"pedido_itens": {
                  Row: {
                    "cor_nome": string,"id": string,"loja_id": string,"ordem": number,"pedido_id": string,"preco_centavos": number,"produto_codigo": string | null,"produto_nome": string,"quantidade": number,"tamanho": string,"variante_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cor_nome": string,"id"?: string,"loja_id": string,"ordem": number,"pedido_id": string,"preco_centavos": number,"produto_codigo"?: string | null,"produto_nome": string,"quantidade": number,"tamanho": string,"variante_id"?: string | null
                  }
                  Update: {
                    "cor_nome"?: string,"id"?: string,"loja_id"?: string,"ordem"?: number,"pedido_id"?: string,"preco_centavos"?: number,"produto_codigo"?: string | null,"produto_nome"?: string,"quantidade"?: number,"tamanho"?: string,"variante_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pedido_itens_pedido_id_loja_id_fkey"
      columns: ["pedido_id","loja_id"]
isOneToOne: false
      referencedRelation: "pedidos"
      referencedColumns: ["id","loja_id"]
    },{
      foreignKeyName: "pedido_itens_pedido_id_loja_id_fkey"
      columns: ["pedido_id","loja_id"]
isOneToOne: false
      referencedRelation: "pedidos_painel"
      referencedColumns: ["id","loja_id"]
    },{
      foreignKeyName: "pedido_itens_variante_id_loja_id_fkey"
      columns: ["variante_id","loja_id"]
isOneToOne: false
      referencedRelation: "variantes"
      referencedColumns: ["id","loja_id"]
    },{
      foreignKeyName: "pedido_itens_variante_id_loja_id_fkey"
      columns: ["variante_id","loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_variantes"
      referencedColumns: ["id","loja_id"]
    }
                  ]
                },"pedido_sequencias": {
                  Row: {
                    "loja_id": string,"ultimo": number
                  }
                  ComputedFields: never
                  Insert: {
                    "loja_id": string,"ultimo": number
                  }
                  Update: {
                    "loja_id"?: string,"ultimo"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "pedido_sequencias_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: true
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pedido_sequencias_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: true
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"pedidos": {
                  Row: {
                    "ajustado_em": string | null,"cancelado_em": string | null,"chave": string,"cidade": string | null,"cliente_nome": string,"cliente_whatsapp": string,"confirmado_em": string | null,"criado_em": string,"expira_em": string,"id": string,"loja_id": string,"numero": number,"observacao": string | null,"origem": string,"status": string,"uf": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ajustado_em"?: string | null,"cancelado_em"?: string | null,"chave": string,"cidade"?: string | null,"cliente_nome": string,"cliente_whatsapp": string,"confirmado_em"?: string | null,"criado_em"?: string,"expira_em"?: string,"id"?: string,"loja_id": string,"numero": number,"observacao"?: string | null,"origem": string,"status"?: string,"uf"?: string | null
                  }
                  Update: {
                    "ajustado_em"?: string | null,"cancelado_em"?: string | null,"chave"?: string,"cidade"?: string | null,"cliente_nome"?: string,"cliente_whatsapp"?: string,"confirmado_em"?: string | null,"criado_em"?: string,"expira_em"?: string,"id"?: string,"loja_id"?: string,"numero"?: number,"observacao"?: string | null,"origem"?: string,"status"?: string,"uf"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pedidos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pedidos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"produtos": {
                  Row: {
                    "categoria_id": string,"codigo": string | null,"criado_em": string,"descricao": string,"destaque": boolean,"id": string,"loja_id": string,"nome": string,"ordem": number,"preco_centavos": number,"publicado_em": string | null,"status": string,"tamanhos": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "categoria_id": string,"codigo"?: string | null,"criado_em"?: string,"descricao"?: string,"destaque"?: boolean,"id"?: string,"loja_id": string,"nome": string,"ordem"?: number,"preco_centavos": number,"publicado_em"?: string | null,"status"?: string,"tamanhos"?: (string)[]
                  }
                  Update: {
                    "categoria_id"?: string,"codigo"?: string | null,"criado_em"?: string,"descricao"?: string,"destaque"?: boolean,"id"?: string,"loja_id"?: string,"nome"?: string,"ordem"?: number,"preco_centavos"?: number,"publicado_em"?: string | null,"status"?: string,"tamanhos"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "produtos_categoria_id_loja_id_fkey"
      columns: ["categoria_id","loja_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id","loja_id"]
    },{
      foreignKeyName: "produtos_categoria_id_loja_id_fkey"
      columns: ["categoria_id","loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_categorias"
      referencedColumns: ["id","loja_id"]
    },{
      foreignKeyName: "produtos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "produtos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"slugs_reservados": {
                  Row: {
                    "slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "slug": string
                  }
                  Update: {
                    "slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"variantes": {
                  Row: {
                    "cor_id": string,"estoque": number,"id": string,"loja_id": string,"ordem": number,"tamanho": string,"volta_em_breve": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "cor_id": string,"estoque"?: number,"id"?: string,"loja_id": string,"ordem"?: number,"tamanho": string,"volta_em_breve"?: boolean
                  }
                  Update: {
                    "cor_id"?: string,"estoque"?: number,"id"?: string,"loja_id"?: string,"ordem"?: number,"tamanho"?: string,"volta_em_breve"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "variantes_cor_id_loja_id_fkey"
      columns: ["cor_id","loja_id"]
isOneToOne: false
      referencedRelation: "cores"
      referencedColumns: ["id","loja_id"]
    },{
      foreignKeyName: "variantes_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "variantes_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "ia_uso_hoje": {
                  Row: {
                    "loja_id": string,"mensagens": number
                  }
                  ComputedFields: never
                  Insert: {
                           "loja_id"?: string | null,"mensagens"?: number | null
                         }
                        Update: {
                           "loja_id"?: string | null,"mensagens"?: number | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "ia_uso_diario_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ia_uso_diario_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"pedidos_painel": {
                  Row: {
                    "ajustado_em": string | null,"cancelado_em": string | null,"cidade": string | null,"cliente_nome": string,"cliente_whatsapp": string,"confirmado_em": string | null,"criado_em": string,"expira_em": string,"id": string,"loja_id": string,"numero": number,"observacao": string | null,"pecas": number | null,"situacao": string | null,"total_centavos": number | null,"uf": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "pedidos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pedidos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"vitrine_categorias": {
                  Row: {
                    "capa_foto_id": string | null,"id": string,"loja_id": string,"nome": string,"ordem": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "categorias_capa_foto_id_fkey"
      columns: ["capa_foto_id"]
isOneToOne: false
      referencedRelation: "fotos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categorias_capa_foto_id_fkey"
      columns: ["capa_foto_id"]
isOneToOne: false
      referencedRelation: "vitrine_fotos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categorias_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categorias_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"vitrine_cores": {
                  Row: {
                    "hex": string,"id": string,"loja_id": string,"nome": string,"ordem": number,"produto_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"vitrine_fotos": {
                  Row: {
                    "caminho": string,"cor_id": string,"id": string,"loja_id": string,"ordem": number,"produto_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "fotos_cor_id_loja_id_fkey"
      columns: ["cor_id","loja_id"]
isOneToOne: false
      referencedRelation: "cores"
      referencedColumns: ["id","loja_id"]
    },{
      foreignKeyName: "fotos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "fotos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"vitrine_lojas": {
                  Row: {
                    "assistente_ligada": boolean | null,"capa_destaques_foto_id": string | null,"capa_novidades_foto_id": string | null,"colecao_titulo": string | null,"cor_destaque": string,"id": string,"informacoes": string,"logo_caminho": string | null,"nome": string,"pedido_minimo_tipo": string | null,"pedido_minimo_valor": number | null,"slug": string,"whatsapp": string
                  }
                  ComputedFields: never
                  Insert: {
                           "assistente_ligada"?: never,"capa_destaques_foto_id"?: string | null,"capa_novidades_foto_id"?: string | null,"colecao_titulo"?: string | null,"cor_destaque"?: string | null,"id"?: string | null,"informacoes"?: string | null,"logo_caminho"?: string | null,"nome"?: string | null,"pedido_minimo_tipo"?: string | null,"pedido_minimo_valor"?: number | null,"slug"?: string | null,"whatsapp"?: string | null
                         }
                        Update: {
                           "assistente_ligada"?: never,"capa_destaques_foto_id"?: string | null,"capa_novidades_foto_id"?: string | null,"colecao_titulo"?: string | null,"cor_destaque"?: string | null,"id"?: string | null,"informacoes"?: string | null,"logo_caminho"?: string | null,"nome"?: string | null,"pedido_minimo_tipo"?: string | null,"pedido_minimo_valor"?: number | null,"slug"?: string | null,"whatsapp"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "lojas_capa_destaques_foto_id_fkey"
      columns: ["capa_destaques_foto_id"]
isOneToOne: false
      referencedRelation: "fotos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lojas_capa_destaques_foto_id_fkey"
      columns: ["capa_destaques_foto_id"]
isOneToOne: false
      referencedRelation: "vitrine_fotos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lojas_capa_novidades_foto_id_fkey"
      columns: ["capa_novidades_foto_id"]
isOneToOne: false
      referencedRelation: "fotos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lojas_capa_novidades_foto_id_fkey"
      columns: ["capa_novidades_foto_id"]
isOneToOne: false
      referencedRelation: "vitrine_fotos"
      referencedColumns: ["id"]
    }
                  ]
                },"vitrine_produtos": {
                  Row: {
                    "capa_caminho": string | null,"categoria_id": string,"descricao": string,"destaque": boolean,"id": string,"loja_id": string,"nome": string,"novidade": boolean | null,"ordem": number,"preco_centavos": number,"publicado_em": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "produtos_categoria_id_loja_id_fkey"
      columns: ["categoria_id","loja_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id","loja_id"]
    },{
      foreignKeyName: "produtos_categoria_id_loja_id_fkey"
      columns: ["categoria_id","loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_categorias"
      referencedColumns: ["id","loja_id"]
    },{
      foreignKeyName: "produtos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "produtos_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                },"vitrine_variantes": {
                  Row: {
                    "cor_id": string,"id": string,"loja_id": string,"ordem": number,"produto_id": string,"quantidade": number | null,"status": string | null,"tamanho": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "variantes_cor_id_loja_id_fkey"
      columns: ["cor_id","loja_id"]
isOneToOne: false
      referencedRelation: "cores"
      referencedColumns: ["id","loja_id"]
    },{
      foreignKeyName: "variantes_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "lojas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "variantes_loja_id_fkey"
      columns: ["loja_id"]
isOneToOne: false
      referencedRelation: "vitrine_lojas"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "admin_definir_limite_ia":
{ Args: { "p_limite": number,"p_loja_id": string }; Returns: undefined
                           },
"admin_definir_status_loja":
{ Args: { "p_loja_id": string,"p_motivo"?: string,"p_nome_esperado"?: string,"p_slug_esperado"?: string,"p_status": string }; Returns: undefined
                           },
"admin_listar_lojas":
{ Args: Record<PropertyKey, never>; Returns: {
              "criado_em": string,"id": string,"limite_ia_dia": number,"motivo_recusa": string,"nome": string,"parecida_com": string,"slug": string,"status": string,"whatsapp": string
            }[]
                           },
"admin_renomear_loja":
{ Args: { "p_loja_id": string,"p_nome": string }; Returns: undefined
                           },
"admin_uso_ia_30d":
{ Args: Record<PropertyKey, never>; Returns: {
              "cache_escrita": number,"cache_leitura": number,"entrada": number,"loja_id": string,"mensagens": number,"saida": number
            }[]
                           },
"alterar_item_pedido":
{ Args: { "p_item_id": string,"p_quantidade": number }; Returns: Json
                           },
"alterar_meu_slug":
{ Args: { "p_slug": string }; Returns: undefined
                           },
"cancelar_pedido":
{ Args: { "p_id": string }; Returns: Json
                           },
"confirmar_pedido":
{ Args: { "p_id": string }; Returns: Json
                           },
"criar_pedido":
{ Args: { "p_chave": string,"p_cliente": Json,"p_itens": Json,"p_loja_id": string,"p_origem": string,"p_segredo": string }; Returns: Json
                           },
"eh_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"eh_dono":
{ Args: { "p_loja_id": string }; Returns: boolean
                           },
"fotos_tornar_capa":
{ Args: { "p_foto": string }; Returns: undefined
                           },
"ia_iniciar_mensagem":
{ Args: { "p_conversa_id": string,"p_loja_id": string,"p_origem": string,"p_segredo": string }; Returns: Json
                           },
"ia_registrar_recusa":
{ Args: { "p_origem": string,"p_segredo": string }; Returns: undefined
                           },
"ia_registrar_tokens":
{ Args: { "p_cache_escrita": number,"p_cache_leitura": number,"p_entrada": number,"p_loja_id": string,"p_saida": number,"p_segredo": string }; Returns: undefined
                           },
"ia_salvar_conversa":
{ Args: { "p_conversa_id": string,"p_mensagens": Json,"p_segredo": string }; Returns: undefined
                           },
"minha_conta_e_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"mover_categoria":
{ Args: { "p_direcao": string,"p_id": string }; Returns: undefined
                           },
"mover_produto":
{ Args: { "p_direcao": string,"p_id": string }; Returns: undefined
                           },
"quantidade_publica":
{ Args: { "p_estoque": number }; Returns: number
                           },
"reativar_pedido":
{ Args: { "p_id": string }; Returns: Json
                           },
"reenviar_para_analise":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"slug_disponivel":
{ Args: { "p_slug": string }; Returns: boolean
                           },
"status_publico":
{ Args: { "p_estoque": number,"p_volta": boolean }; Returns: string
                           }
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
