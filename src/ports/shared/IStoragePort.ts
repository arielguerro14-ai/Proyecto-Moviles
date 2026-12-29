export interface IStoragePort {
  get<TValue>(key: string): Promise<TValue | null>;
  set<TValue>(key: string, value: TValue): Promise<void>;
  remove(key: string): Promise<void>;
}
