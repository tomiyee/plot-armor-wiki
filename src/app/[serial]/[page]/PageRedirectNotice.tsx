import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { Box } from "@/components/ui/Box";
import { buttonVariants } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";

type PageRedirectNoticeProps = {
  /** Chapter the redirect starts at, e.g. "Chapter 4". */
  chapterLabel: string;
  /** Title of the page readers are sent to, at the current cutoff. */
  targetTitle: string;
  /** Path of the page readers are sent to. */
  targetHref: string;
};

/**
 * Notice for admins viewing a page that redirects. Readers never see it because
 * they are redirected before the page renders.
 */
export function PageRedirectNotice(props: PageRedirectNoticeProps) {
  const { chapterLabel, targetTitle, targetHref } = props;
  return (
    <Box
      role="status"
      className="flex-wrap items-center justify-between gap-3 rounded-lg border border-accent-foreground/20 bg-accent px-4 py-3"
    >
      <Text className="text-sm text-accent-foreground">
        As of {chapterLabel}, this page redirects to{" "}
        <strong>{targetTitle}</strong>.
      </Text>
      <Link href={targetHref} className={buttonVariants({ size: "sm" })}>
        Go to {targetTitle}
        <ArrowRightIcon />
      </Link>
    </Box>
  );
}
