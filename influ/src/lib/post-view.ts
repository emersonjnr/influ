// Converte o post do banco no formato que o componente do feed recebe.
import type { FeedPost } from "./social";
import type { PostView } from "@/components/post-card";

export function toPostView(p: FeedPost): PostView {
  return {
    id: p.id, text: p.text, imageUrl: p.imageUrl, createdAt: p.createdAt.toISOString(),
    likesCount: p.likesCount, commentsCount: p.commentsCount, sharesCount: p.sharesCount,
    authorId: p.authorId, authorName: p.authorName, authorRole: p.authorRole, authorAvatar: p.author.avatarUrl,
    likedByMe: p.likedByMe, followingAuthor: p.followingAuthor, lastComment: p.lastComment,
    offer: p.offer, campaign: p.campaign,
  };
}
