"use server";

import { getAllProducts as readCatalog } from "./data";

export async function getAllProducts() {
  return readCatalog();
}
