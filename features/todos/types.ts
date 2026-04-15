/** A decrypted todo as seen by the UI — never contains raw ciphertext. */
export interface Todo {
  id: string;
  title: string;
  isCompleted: boolean;
  createdAt: string; // ISO 8601
  updatedAt: string;
}
