import { useEffect, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Select, Button, Alert } from "antd";
import { getWorkforceUsers } from "../api/workforce-users.api";
import { WORKFORCE_USERS_QUERY_KEY } from "../hooks/query-keys";
import { useTranslation } from "../i18n/language";

export function InitialTeamMembers({
  value,
  onChange,
  id,
}: {
  value?: number[];
  onChange?: (ids: number[]) => void;
  id?: string;
}) {
  const t = useTranslation();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const query = useInfiniteQuery({
    queryKey: [WORKFORCE_USERS_QUERY_KEY, "initial-members", search],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      getWorkforceUsers(
        {
          page: pageParam,
          limit: 30,
          isActive: true,
          search: search || undefined,
          table: JSON.stringify({
            teams: ["none"],
            sort: "fullName",
            direction: "asc",
          }),
        },
        signal,
      ),
    getNextPageParam: (last) =>
      last.data.length && last.page * last.limit < last.total
        ? last.page + 1
        : undefined,
  });
  const pending = search !== text.trim() || query.isPending;
  const options = pending
    ? []
    : query.data?.pages
        .flatMap((page) => page.data)
        .filter((p) => p.isActive && p.teamId === null)
        .map((p) => ({
          value: p.id,
          label: p.firstName + " " + p.lastName + " · " + p.registrationNumber,
        }));
  return (
    <>
      <Select<number[]>
        id={id}
        value={value ?? []}
        mode="multiple"
        allowClear
        maxTagCount={3}
        style={{ width: "100%" }}
        placeholder={t("Ad, soyad veya sicil numarasıyla ara")}
        showSearch={{
          filterOption: false,
          onSearch: setText,
          searchValue: text,
        }}
        loading={pending || query.isFetching}
        options={options}
        onChange={(ids) => {
          onChange?.(ids);
          setText("");
        }}
        onPopupScroll={(event) => {
          const list = event.currentTarget;
          if (
            list.scrollTop + list.clientHeight >= list.scrollHeight - 30 &&
            query.hasNextPage &&
            !query.isFetching
          )
            void query.fetchNextPage();
        }}
        notFoundContent={
          pending ? t("Personel yükleniyor") : t("Uygun personel bulunamadı")
        }
      />
      {query.isError && (
        <Alert
          showIcon
          type="warning"
          title={t("Personel listesi yüklenemedi")}
          action={
            <Button onClick={() => void query.refetch()}>
              {t("Yeniden dene")}
            </Button>
          }
        />
      )}
    </>
  );
}
