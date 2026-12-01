import { Link } from "react-router-dom";
import type { LinkProps } from "react-router-dom";
import { useReturnInfo } from "../navigation/use-smart-navigation";
export function ReturnLink({ state, ...props }: LinkProps) {
  const origin = useReturnInfo();
  return (
    <Link
      {...props}
      state={{
        ...(state && typeof state === "object" ? state : {}),
        ekiperaReturn: origin,
      }}
    />
  );
}
