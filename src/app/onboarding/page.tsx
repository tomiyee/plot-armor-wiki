import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PageContainer } from "@/components/ui/PageContainer";
import { Text } from "@/components/ui/Text";
import { UsernameForm } from "./UsernameForm";
import { MainScrollArea } from "@/components/ui/MainScrollArea";

export const metadata: Metadata = { title: "Choose a username" };

export default async function OnboardingPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/api/auth/signin");
  }

  // Already has a username - nothing to do here
  if (session.user.username !== null) {
    redirect("/");
  }

  return (
    <MainScrollArea className="overflow-y-scroll">
      <PageContainer className="max-w-sm">
        <Text variant="h1" className="text-2xl mb-2">
          Welcome to PlotArmor Wiki!
        </Text>
        <Text variant="body" muted className="mb-2">
          Choose a username to complete your profile.
        </Text>
        <Text variant="body" muted className="mb-8 text-sm">
          New to PlotArmor?{" "}
          <Link
            href="/help#what-is-plotarmor"
            className="text-primary hover:underline"
          >
            See how it works.
          </Link>
        </Text>
        <UsernameForm />
      </PageContainer>
    </MainScrollArea>
  );
}
