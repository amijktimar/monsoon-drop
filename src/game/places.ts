export type PoiType = "village" | "market" | "school" | "hospital" | "factory" | "port" | "resort" | "farm" | "tower" | "fort" | "camp" | "lighthouse";
export const PLACES: Record<string, { name: string; type: PoiType }[]> = {
  dhaka: [
    { name: "পুরান বাজার", type: "market" }, { name: "সদর হাসপাতাল", type: "hospital" }, { name: "শহীদ স্মৃতি স্কুল", type: "school" },
    { name: "বুড়িগঙ্গা বন্দর", type: "port" }, { name: "টঙ্গী কারখানা", type: "factory" }, { name: "আশুলিয়া গ্রাম", type: "village" },
    { name: "গুলশান টাওয়ার", type: "tower" }, { name: "ধানমন্ডি রিসোর্ট", type: "resort" }, { name: "সাভার খামার", type: "farm" },
    { name: "লালবাগ কেল্লা", type: "fort" }, { name: "হাতিরঝিল ক্যাম্প", type: "camp" },
  ],
  bandarban: [
    { name: "বান্দরবান বাজার", type: "market" }, { name: "মেঘলা রিসোর্ট", type: "resort" }, { name: "নীলগিরি ক্যাম্প", type: "camp" },
    { name: "শৈলপ্রপাত গ্রাম", type: "village" }, { name: "চিম্বুক টাওয়ার", type: "tower" }, { name: "পাহাড়ি স্কুল", type: "school" },
    { name: "পাহাড়তলী খামার", type: "farm" }, { name: "সাঙ্গু কারখানা", type: "factory" }, { name: "তাজিংডং কেল্লা", type: "fort" },
    { name: "কেওক্রাডং হাসপাতাল", type: "hospital" }, { name: "রুমা ঘাট", type: "port" },
  ],
  coxs: [
    { name: "কক্স বাজার", type: "market" }, { name: "লাবণী রিসোর্ট", type: "resort" }, { name: "ইনানী বন্দর", type: "port" },
    { name: "হিমছড়ি ক্যাম্প", type: "camp" }, { name: "মহেশখালী গ্রাম", type: "village" }, { name: "সুগন্ধা হাসপাতাল", type: "hospital" },
    { name: "ডুলাহাজারা খামার", type: "farm" }, { name: "টেকনাফ বাতিঘর", type: "lighthouse" }, { name: "রামু স্কুল", type: "school" },
    { name: "মেরিন কারখানা", type: "factory" }, { name: "সোনাদিয়া কেল্লা", type: "fort" },
  ],
  neon: [
    { name: "নিয়ন বাজার", type: "market" }, { name: "সানসেট রিসোর্ট", type: "resort" }, { name: "গোলাপি বন্দর", type: "port" },
    { name: "সায়ান টাওয়ার", type: "tower" }, { name: "পাম ক্যাম্প", type: "camp" }, { name: "সিটি হাসপাতাল", type: "hospital" },
    { name: "মনসুন স্কুল", type: "school" }, { name: "কোস্ট কারখানা", type: "factory" }, { name: "লাইটহাউস পয়েন্ট", type: "lighthouse" },
    { name: "রঙিন গ্রাম", type: "village" }, { name: "বেলাভূমি খামার", type: "farm" },
  ],
  desert: [
    { name: "মরু বাজার", type: "market" }, { name: "ওয়েসিস রিসোর্ট", type: "resort" }, { name: "তেল শোধনাগার", type: "factory" },
    { name: "পুরোনো কেল্লা", type: "fort" }, { name: "বেদুইন ক্যাম্প", type: "camp" }, { name: "ক্যারাভান ঘাঁটি", type: "port" },
    { name: "মরুগ্রাম", type: "village" }, { name: "আকাশ টাওয়ার", type: "tower" }, { name: "মরু হাসপাতাল", type: "hospital" },
    { name: "খেজুর খামার", type: "farm" }, { name: "পাথুরে স্কুল", type: "school" },
  ],
};
