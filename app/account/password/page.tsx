import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/auth";
import PasswordForm from "@/components/password-form";
export default async function Page() {
  const user = await currentAccount();
  if (!user) redirect("/login");
  return <PasswordForm username={user.username} />;
}
