/**
 * Shared UI components: Navbar, Search Dropdown, Notifications Popover, Avatars, and Post Cards.
 */

function renderAvatarHtml(user, sizeClass = "avatar-md") {
  const name = user?.full_name || user?.username || "?";
  const color = getAvatarColor(user?.username || name);
  if (user?.avatar_url) {
    return `<div class="avatar ${sizeClass}" style="background:${color};">
      <img src="${escapeHtml(resolveMediaUrl(user.avatar_url))}" alt="${escapeHtml(name)}" />
    </div>`;
  }
  return `<div class="avatar ${sizeClass}" style="background:${color};">${escapeHtml(getInitials(name))}</div>`;
}

function setAvatarElement(element, user) {
  if (!element || !user) return;
  const color = getAvatarColor(user.username || user.full_name);
  element.style.backgroundColor = color;
  if (user.avatar_url) {
    element.innerHTML = `<img src="${escapeHtml(resolveMediaUrl(user.avatar_url))}" alt="${escapeHtml(user.full_name)}" />`;
  } else {
    element.textContent = getInitials(user.full_name || user.username);
  }
}

async function initNavbar(currentUser, activePage) {
  const root = document.getElementById("navbar-root");
  if (!root || !currentUser) return;

  root.className = "navbar";
  root.innerHTML = `
    <div class="navbar-inner">
      <div class="navbar-left">
        <a href="index.html" class="brand-logo">
          <span class="brand-mark">S</span>
          <span>SOCIAL</span>
        </a>

        <div class="nav-search-wrap">
          <span class="nav-search-icon" aria-hidden="true">&#128269;</span>
          <input
            id="global-user-search"
            type="search"
            class="nav-search-input"
            placeholder="Search colleagues by name, role, or team..."
            autocomplete="off"
          />
          <div id="global-search-dropdown" class="nav-search-dropdown hidden"></div>
        </div>
      </div>

      <nav class="navbar-right">
        <a href="index.html" class="nav-link ${activePage === "feed" ? "active" : ""}">
          <span class="nav-label">Feed</span>
        </a>
        <a href="profile.html" class="nav-link ${activePage === "profile" ? "active" : ""}">
          <span class="nav-label">Profile</span>
        </a>
        ${
          currentUser.is_admin
            ? `<a href="admin.html" class="nav-link ${activePage === "admin" ? "active" : ""}">
                 <span class="nav-label">Admin</span>
               </a>`
            : ""
        }

        <div class="notif-wrapper">
          <button id="notif-bell-btn" type="button" class="nav-icon-btn" title="Notifications" aria-label="Notifications">
            &#128276;
            <span id="notif-unread-badge" class="notif-badge hidden">0</span>
          </button>

          <div id="notif-popover" class="notif-popover hidden">
            <div class="notif-popover-header">
              <strong style="font-size: 0.92rem;">Notifications</strong>
              <button id="mark-all-read-btn" type="button" class="btn btn-ghost btn-xs">Mark all read</button>
            </div>
            <div id="notif-popover-list" class="notif-popover-list">
              <div class="empty-state" style="padding: 24px;">Loading...</div>
            </div>
          </div>
        </div>

        <a href="profile.html" title="${escapeHtml(currentUser.full_name)}">
          ${renderAvatarHtml(currentUser, "avatar-sm")}
        </a>

        <button id="logout-btn" type="button" class="btn btn-ghost btn-sm">Logout</button>
      </nav>
    </div>
  `;

  document.getElementById("logout-btn").addEventListener("click", performLogout);

  setupGlobalSearch();
  await setupNotifications();
}

function setupGlobalSearch() {
  const input = document.getElementById("global-user-search");
  const dropdown = document.getElementById("global-search-dropdown");
  if (!input || !dropdown) return;

  const runSearch = debounce(async (query) => {
    const trimmed = query.trim();
    if (!trimmed) {
      dropdown.classList.add("hidden");
      dropdown.innerHTML = "";
      return;
    }

    try {
      const users = await SocialAPI.searchUsers(trimmed, 8);
      if (users.length === 0) {
        dropdown.innerHTML = `<div class="empty-state" style="padding: 18px;">No colleagues matched "${escapeHtml(trimmed)}".</div>`;
      } else {
        dropdown.innerHTML = users
          .map(
            (u) => `
              <a href="profile.html?id=${u.id}" class="person-row" style="padding: 10px 14px;">
                <div class="person-info">
                  ${renderAvatarHtml(u, "avatar-sm")}
                  <div class="person-meta">
                    <span class="person-name">${escapeHtml(u.full_name)}</span>
                    <span class="person-sub">@${escapeHtml(u.username)} &bull; ${escapeHtml(u.job_title)} (${escapeHtml(u.department)})</span>
                  </div>
                </div>
              </a>
            `
          )
          .join("");
      }
      dropdown.classList.remove("hidden");
    } catch {
      dropdown.classList.add("hidden");
    }
  }, 240);

  input.addEventListener("input", (event) => runSearch(event.target.value));
  input.addEventListener("focus", () => {
    if (input.value.trim() && dropdown.innerHTML) {
      dropdown.classList.remove("hidden");
    }
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".nav-search-wrap")) {
      dropdown.classList.add("hidden");
    }
  });
}

async function setupNotifications() {
  const bellBtn = document.getElementById("notif-bell-btn");
  const popover = document.getElementById("notif-popover");
  const badge = document.getElementById("notif-unread-badge");
  const listEl = document.getElementById("notif-popover-list");
  const markAllBtn = document.getElementById("mark-all-read-btn");
  if (!bellBtn || !popover) return;

  async function refreshNotifications() {
    try {
      const data = await SocialAPI.getNotifications(25);
      if (data.unread_count > 0) {
        badge.textContent = data.unread_count > 99 ? "99+" : String(data.unread_count);
        badge.classList.remove("hidden");
      } else {
        badge.classList.add("hidden");
      }

      if (data.items.length === 0) {
        listEl.innerHTML = `<div class="empty-state" style="padding: 24px;">You're all caught up!</div>`;
        return;
      }

      listEl.innerHTML = data.items
        .map(
          (item) => `
            <div
              class="notif-item ${item.is_read ? "" : "unread"}"
              data-notif-id="${item.id}"
              data-post-id="${item.post_id || ""}"
              data-actor-id="${item.actor.id}"
            >
              ${renderAvatarHtml(item.actor, "avatar-sm")}
              <div style="flex: 1; min-width: 0;">
                <div style="font-size: 0.84rem; color: var(--text-primary);">${escapeHtml(item.message)}</div>
                <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 2px;">${escapeHtml(formatRelativeTime(item.created_at))}</div>
              </div>
              ${item.is_read ? "" : `<span class="notif-dot" title="Unread"></span>`}
            </div>
          `
        )
        .join("");
    } catch {
      listEl.innerHTML = `<div class="empty-state" style="padding: 20px;">Could not load notifications.</div>`;
    }
  }

  await refreshNotifications();

  bellBtn.addEventListener("click", async (event) => {
    event.stopPropagation();
    const opening = popover.classList.contains("hidden");
    popover.classList.toggle("hidden");
    if (opening) {
      await refreshNotifications();
    }
  });

  markAllBtn.addEventListener("click", async (event) => {
    event.stopPropagation();
    try {
      await SocialAPI.markAllNotificationsRead();
      await refreshNotifications();
      showToast("All notifications marked as read.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  listEl.addEventListener("click", async (event) => {
    const item = event.target.closest(".notif-item");
    if (!item) return;

    const notifId = item.getAttribute("data-notif-id");
    const postId = item.getAttribute("data-post-id");
    const actorId = item.getAttribute("data-actor-id");

    try {
      await SocialAPI.markNotificationRead(notifId);
    } catch {
      // Continue navigation even if mark read fails
    }

    if (postId) {
      window.location.href = `index.html?post=${encodeURIComponent(postId)}`;
    } else if (actorId) {
      window.location.href = `profile.html?id=${encodeURIComponent(actorId)}`;
    }
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".notif-wrapper")) {
      popover.classList.add("hidden");
    }
  });
}

function renderCommentHtml(comment, postAuthorId, currentUser) {
  const canDelete =
    currentUser.is_admin ||
    comment.author.id === currentUser.id ||
    postAuthorId === currentUser.id;

  return `
    <div class="comment-item" data-comment-id="${comment.id}">
      <a href="profile.html?id=${comment.author.id}">
        ${renderAvatarHtml(comment.author, "avatar-sm")}
      </a>
      <div class="comment-bubble">
        <div class="comment-head">
          <div>
            <a href="profile.html?id=${comment.author.id}" class="comment-author">${escapeHtml(comment.author.full_name)}</a>
            <span class="comment-time">&bull; ${escapeHtml(formatRelativeTime(comment.created_at))}</span>
          </div>
          ${
            canDelete
              ? `<button type="button" class="btn btn-ghost btn-xs delete-comment-btn" data-comment-id="${comment.id}" title="Delete comment">&times;</button>`
              : ""
          }
        </div>
        <div class="comment-text">${escapeHtml(comment.content)}</div>
      </div>
    </div>
  `;
}

function renderPostCard(post, currentUser, highlightedPostId = null) {
  const canDelete = currentUser.is_admin || post.author.id === currentUser.id;
  const isHighlighted = highlightedPostId && Number(highlightedPostId) === post.id;

  return `
    <article class="card post-card ${isHighlighted ? "highlighted" : ""}" id="post-${post.id}" data-post-id="${post.id}">
      <div class="post-header">
        <div class="post-author-wrap">
          <a href="profile.html?id=${post.author.id}">
            ${renderAvatarHtml(post.author, "avatar-md")}
          </a>
          <div class="post-author-meta">
            <a href="profile.html?id=${post.author.id}" class="post-author-name">
              <span>${escapeHtml(post.author.full_name)}</span>
              ${post.author.is_admin ? `<span class="badge badge-primary">Admin</span>` : ""}
            </a>
            <div class="post-author-sub">
              ${escapeHtml(post.author.job_title)} &bull; ${escapeHtml(post.author.department)} &bull; ${escapeHtml(formatRelativeTime(post.created_at))}
            </div>
          </div>
        </div>

        ${
          canDelete
            ? `<button type="button" class="btn btn-ghost btn-xs delete-post-btn" data-post-id="${post.id}" title="Delete post">Delete</button>`
            : ""
        }
      </div>

      <div class="post-content">${escapeHtml(post.content)}</div>

      ${
        post.image_url
          ? `<div class="post-media"><img src="${escapeHtml(resolveMediaUrl(post.image_url))}" alt="Post attachment" loading="lazy" /></div>`
          : ""
      }

      <div class="post-counts">
        <span class="likes-count-label">${post.likes_count} ${post.likes_count === 1 ? "like" : "likes"}</span>
        <span class="comments-count-label">${post.comments_count} ${post.comments_count === 1 ? "comment" : "comments"}</span>
      </div>

      <div class="post-actions">
        <button type="button" class="post-action-btn like-btn ${post.is_liked ? "liked" : ""}" data-post-id="${post.id}">
          <span>&#9829;</span>
          <span>${post.is_liked ? "Liked" : "Like"}</span>
        </button>
        <button type="button" class="post-action-btn toggle-comments-btn" data-post-id="${post.id}">
          <span>&#128172;</span>
          <span>Comment</span>
        </button>
      </div>

      <div class="comments-section ${post.comments.length > 0 ? "" : "hidden"}" id="comments-section-${post.id}">
        <div class="comment-list" id="comment-list-${post.id}">
          ${post.comments.map((c) => renderCommentHtml(c, post.author.id, currentUser)).join("")}
        </div>
        <form class="comment-form" data-post-id="${post.id}">
          <input
            type="text"
            class="comment-input"
            placeholder="Write a comment..."
            maxlength="1000"
            required
          />
          <button type="submit" class="btn btn-primary btn-sm">Reply</button>
        </form>
      </div>
    </article>
  `;
}

function bindPostInteractions(container, currentUser, onPostDeleted = null) {
  if (!container) return;

  container.addEventListener("click", async (event) => {
    const likeBtn = event.target.closest(".like-btn");
    if (likeBtn) {
      const postId = Number(likeBtn.getAttribute("data-post-id"));
      const card = container.querySelector(`#post-${postId}`);
      try {
        const res = await SocialAPI.toggleLike(postId);
        likeBtn.classList.toggle("liked", res.liked);
        likeBtn.querySelector("span:last-child").textContent = res.liked ? "Liked" : "Like";
        const countEl = card.querySelector(".likes-count-label");
        countEl.textContent = `${res.likes_count} ${res.likes_count === 1 ? "like" : "likes"}`;
      } catch (err) {
        showToast(err.message, "error");
      }
      return;
    }

    const toggleCommentsBtn = event.target.closest(".toggle-comments-btn");
    if (toggleCommentsBtn) {
      const postId = Number(toggleCommentsBtn.getAttribute("data-post-id"));
      const section = document.getElementById(`comments-section-${postId}`);
      if (section) {
        section.classList.toggle("hidden");
        if (!section.classList.contains("hidden")) {
          const input = section.querySelector(".comment-input");
          if (input) input.focus();
        }
      }
      return;
    }

    const deletePostBtn = event.target.closest(".delete-post-btn");
    if (deletePostBtn) {
      const postId = Number(deletePostBtn.getAttribute("data-post-id"));
      if (!window.confirm("Delete this post permanently?")) return;
      try {
        await SocialAPI.deletePost(postId);
        const card = container.querySelector(`#post-${postId}`);
        if (card) card.remove();
        showToast("Post deleted.", "success");
        if (onPostDeleted) onPostDeleted(postId);
      } catch (err) {
        showToast(err.message, "error");
      }
      return;
    }

    const deleteCommentBtn = event.target.closest(".delete-comment-btn");
    if (deleteCommentBtn) {
      const commentId = Number(deleteCommentBtn.getAttribute("data-comment-id"));
      const card = deleteCommentBtn.closest(".post-card");
      const postId = Number(card.getAttribute("data-post-id"));
      try {
        await SocialAPI.deleteComment(postId, commentId);
        const commentRow = deleteCommentBtn.closest(".comment-item");
        if (commentRow) commentRow.remove();
        const remaining = card.querySelectorAll(".comment-item").length;
        card.querySelector(".comments-count-label").textContent =
          `${remaining} ${remaining === 1 ? "comment" : "comments"}`;
        showToast("Comment removed.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    }
  });

  container.addEventListener("submit", async (event) => {
    const commentForm = event.target.closest(".comment-form");
    if (!commentForm) return;
    event.preventDefault();

    const postId = Number(commentForm.getAttribute("data-post-id"));
    const input = commentForm.querySelector(".comment-input");
    const submitBtn = commentForm.querySelector("button[type='submit']");
    const content = input.value.trim();
    if (!content) return;

    submitBtn.disabled = true;
    try {
      const comment = await SocialAPI.addComment(postId, content);
      const listEl = document.getElementById(`comment-list-${postId}`);
      listEl.insertAdjacentHTML("beforeend", renderCommentHtml(comment, currentUser.id, currentUser));
      input.value = "";

      const card = container.querySelector(`#post-${postId}`);
      const count = card.querySelectorAll(".comment-item").length;
      card.querySelector(".comments-count-label").textContent =
        `${count} ${count === 1 ? "comment" : "comments"}`;
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      submitBtn.disabled = false;
    }
  });
}
