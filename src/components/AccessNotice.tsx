import type { ReactNode } from "react";
import { PageContainer } from "@/components/ui/PageContainer";
import { Text } from "@/components/ui/Text";
import { Box } from "@/components/ui/Box";

type AccessNoticeProps = {
  /** Short heading stating what the visitor can't do yet, e.g. "Sign in to create pages". */
  title: string;
  /** One or two sentences explaining why and what to do instead. */
  description: ReactNode;
  /** Action links/buttons rendered in a row under the description. */
  actions?: ReactNode;
};

/**
 * Centered notice shown in place of a gated form (sign-in required, admin
 * only). Prefer this over `notFound()` for permission failures: a 404 tells
 * the visitor the link is broken, which is false and gives them no next step.
 *
 * @example
 * <AccessNotice
 *   title="Sign in to create pages"
 *   description="You need an account to add pages to this wiki."
 *   actions={<Link href="/signin" className={buttonVariants()}>Sign in</Link>}
 * />
 */
export function AccessNotice(props: AccessNoticeProps) {
  const { title, description, actions } = props;
  return (
    <PageContainer className="flex max-w-lg flex-col items-center gap-6 py-24 text-center">
      <Text variant="h1" className="text-2xl">
        {title}
      </Text>
      <Text muted>{description}</Text>
      {actions && <Box className="flex-wrap justify-center gap-3">{actions}</Box>}
    </PageContainer>
  );
}
