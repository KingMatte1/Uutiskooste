import { NextResponse } from "next/server";
import { haeHistoriaPaivamaarat, haeSnapshotit } from "@/lib/store";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const pvm = searchParams.get("pvm");

  if (pvm) {
    const snapshots = haeSnapshotit(pvm);
    return NextResponse.json(snapshots);
  }

  return NextResponse.json(haeHistoriaPaivamaarat());
}
