"use client";

import { useState } from "react";
import Image from "next/image";
import { HelpCircleIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SignOutButton } from "@/components/navbar/SignOutButton";
import { SpoilerBannerMenuItem } from "@/components/navbar/SpoilerBannerMenuItem";
import { ThemeMenuItem } from "@/components/navbar/ThemeMenuItem";
import { Menu, MenuItem } from "../ui/Menu";

type UserMenuProps = {
  /** Display name of the authenticated user. */
  name: string | null | undefined;
  /** Avatar image URL of the authenticated user. */
  image: string | null | undefined;
};

/**
 * Client Component that owns the open/close state for the user avatar dropdown.
 * Separated from the async Server Component `AuthControls` so that `useState`
 * can be used without converting the parent to a Client Component.
 *
 * @example
 * <UserMenu name={session.user.name} image={session.user.image} />
 */
export function UserMenu(props: UserMenuProps) {
  const { name, image } = props;
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Menu
      isOpen={isOpen}
      align="right"
      aria-label="Account"
      contents={
        <>
          <MenuItem href="/help" onClick={() => setIsOpen(false)}>
            <HelpCircleIcon className="size-4" />
            Help
          </MenuItem>
          <ThemeMenuItem />
          <SpoilerBannerMenuItem />
          <SignOutButton />
        </>
      }
      onClose={() => setIsOpen(false)}
    >
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setIsOpen((v) => !v)}
        aria-label="Account menu"
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        {image ? (
          <Image
            src={image}
            alt=""
            width={28}
            height={28}
            className="rounded-full"
          />
        ) : (
          <span className="inline-flex size-7 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
            {name?.[0]?.toUpperCase() ?? "?"}
          </span>
        )}
      </Button>
    </Menu>
  );
}
