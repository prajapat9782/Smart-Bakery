/** JSON column value (kept flat: TypeORM insert types choke on recursive types). */
export type Json = string | number | boolean | null | object;
