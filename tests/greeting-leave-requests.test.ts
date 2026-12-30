import { describe, it, expect } from "vitest";

describe("Greeting Leave Requests filtering and permissions logic", () => {
  type LeaveItem = {
    id: string;
    status: string;
    type: string;
    days: number;
    applicant?: { name: string; department?: string };
  };

  const sampleRequests: LeaveItem[] = [
    { id: "1", status: "Pending", type: "Annual", days: 3, applicant: { name: "Alice", department: "Engineering" } },
    { id: "2", status: "Pending Director Approval", type: "Medical", days: 6, applicant: { name: "Bob", department: "HR" } },
    { id: "3", status: "Approved", type: "Casual", days: 1, applicant: { name: "Charlie", department: "Finance" } },
    { id: "4", status: "Rejected", type: "Annual", days: 2, applicant: { name: "Dave", department: "Sales" } },
  ];

  it("filters only pending requests for greeting card", () => {
    const pending = sampleRequests.filter((r) => r.status.toLowerCase().includes("pending"));
    expect(pending).toHaveLength(2);
    expect(pending.map((p) => p.id)).toEqual(["1", "2"]);
  });

  it("filters pending HR confirmation vs pending director approval correctly", () => {
    const pendingHr = sampleRequests.filter((r) => r.status === "Pending");
    const pendingDirector = sampleRequests.filter((r) => r.status === "Pending Director Approval");

    expect(pendingHr).toHaveLength(1);
    expect(pendingHr[0].applicant?.name).toBe("Alice");

    expect(pendingDirector).toHaveLength(1);
    expect(pendingDirector[0].applicant?.name).toBe("Bob");
  });

  it("identifies escalation for leave requests longer than 5 days", () => {
    const escalated = sampleRequests.filter((r) => r.days > 5);
    expect(escalated).toHaveLength(1);
    expect(escalated[0].applicant?.name).toBe("Bob");
  });
});
