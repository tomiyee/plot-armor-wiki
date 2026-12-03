import NewSerialForm from "./NewSerialForm";
import { fetchAllSerials } from "@/data/serials/queries";

type Props = {
  searchParams: Promise<{ title?: string }>;
};

export default async function NewSerialPage({ searchParams }: Props) {
  const [{ title }, serials] = await Promise.all([
    searchParams,
    fetchAllSerials(),
  ]);
  const existingSerials = serials.map(({ title, slug, splashArtUrl }) => ({
    title,
    slug,
    splashArtUrl,
  }));
  return <NewSerialForm defaultTitle={title} existingSerials={existingSerials} />;
}
