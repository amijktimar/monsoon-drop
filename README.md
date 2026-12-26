# মনসুন ড্রপ

বাংলাদেশি আবহের 3D ব্যাটল রয়্যাল গেম (Next.js + Three.js + Postgres লিডারবোর্ড)।

## নিজের কম্পিউটারে চালানো
```bash
npm install
cp .env.example .env.local   # তারপর DATABASE_URL বসান (না দিলেও গেম চলে, শুধু লিডারবোর্ড ফাঁকা থাকে)
npm run dev                  # http://localhost:3000
```

## অনলাইনে দেওয়া (Vercel + Neon)
১. Neon এ প্রজেক্ট খুলে connection string নিন, SQL Editor এ `sql/schema.sql` চালান।
২. এই কোড GitHub এ তুলুন।
৩. Vercel এ GitHub রিপো import করুন, Environment Variables এ `DATABASE_URL` বসান, Deploy চাপুন।

## মডেল ও লাইসেন্স
`public/models/` এর অবতার মডেল (Soldier, Michelle, Xbot, Robot, ReadyPlayer) three.js এর উদাহরণ-ফাইল থেকে নেওয়া, যেগুলো Mixamo ভিত্তিক।
বাজারে ছাড়ার আগে Adobe Mixamo এর শর্ত নিজে যাচাই করুন, অথবা নিজের মডেল দিয়ে বদলে নিন।

## গানের নোট
লবির গান "Bella Ciao" নামের ঐতিহ্যবাহী (অজ্ঞাতনামা) ইতালীয় লোকগানের সুর, যা কোডের ভেতরেই সিন্থেসাইজার দিয়ে বাজানো হয় (`src/game/sfx.ts`), কোনো রেকর্ডিং ফাইল ব্যবহার হয়নি।
